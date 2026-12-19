import express, { type Express, type NextFunction, type Request, type Response } from "express";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { createContext, type AppContext, type RateLimitConfig, type ServerConfig } from "./context.js";
import { buildExportSnapshot } from "./export.js";
import {
  createOrResumeRun,
  getGameMap,
  getGameRunView,
  processGameEvents,
  processGameResponse,
  startOrResumeGameSession,
  type GameEventsRequest,
  type GameIdentity,
  type GameResponseRequest,
} from "./game.js";
import {
  computeNextInfo,
  enrollOrResume,
  getCurrentCaseView,
  persistDerivedIncomplete,
  processEvents,
  processResponse,
  writeTx,
  type EventsRequest,
  type ResponseRequest,
} from "./study.js";
import {
  HttpError,
  parseCookies,
  serializeCookie,
  sha256Hex,
  timingSafeEqualHex,
} from "./util.js";

// ---------------------------------------------------------------------------
// Strict Zod schemas (reject unknown fields, free text, client score fields)
// ---------------------------------------------------------------------------

const sessionSchema = z
  .object({
    participant_code: z.string().max(200).optional(),
    consent_version: z.string().min(1).max(100),
    consent_accepted: z.boolean(),
  })
  .strict();

const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("case_open") }).strict(),
  z.object({ type: z.literal("undo") }).strict(),
  z.object({ type: z.literal("redo") }).strict(),
  z.object({ type: z.literal("reset") }).strict(),
  z.object({ type: z.literal("breakdown_open") }).strict(),
  z.object({ type: z.literal("hint_request") }).strict(),
  z
    .object({
      type: z.literal("move"),
      program: z.enum(["A", "B"]),
      passFrom: z.string().min(1).max(64),
      passTo: z.string().min(1).max(64),
    })
    .strict(),
]);

const studyEventsSchema = z
  .object({
    phase: z.enum(["pre", "practice", "post", "delayed"]),
    case_id: z.string().min(1).max(64),
    expected_seq: z.number().int().min(0),
    request_id: z.string().min(1).max(128),
    actions: z.array(actionSchema).min(1).max(100),
  })
  .strict();

const commitSchema = z
  .object({
    comparison: z.enum(["overall", "by_level"]),
    numbers: z.tuple([z.string().min(1).max(64), z.string().min(1).max(64)]),
    headline: z.string().min(1).max(128),
    limitation: z.string().min(1).max(128),
  })
  .strict();

const studyResponseSchema = z
  .object({
    phase: z.enum(["pre", "practice", "post", "delayed"]),
    case_id: z.string().min(1).max(64),
    expected_seq: z.number().int().min(0),
    request_id: z.string().min(1).max(128),
    commit: commitSchema,
  })
  .strict();

const gameSessionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start") }).strict(),
  z.object({ action: z.literal("resume"), resume_code: z.string().min(1).max(200) }).strict(),
  z.object({ action: z.literal("demo") }).strict(),
  z.object({ action: z.literal("judge_demo") }).strict(),
]);

const gameRunCreateSchema = z
  .object({
    puzzle_id: z.string().min(1).max(64),
    request_id: z.string().min(1).max(128),
    mode: z.enum(["judge_demo"]).optional(),
  })
  .strict();

const gameEventsSchema = z
  .object({
    case_id: z.string().min(1).max(64),
    expected_seq: z.number().int().min(0),
    request_id: z.string().min(1).max(128),
    actions: z.array(actionSchema).min(1).max(100),
  })
  .strict();

const gameResponseSchema = z
  .object({
    case_id: z.string().min(1).max(64),
    expected_seq: z.number().int().min(0),
    request_id: z.string().min(1).max(128),
    commit: commitSchema,
  })
  .strict();

// ---------------------------------------------------------------------------
// Simple in-memory fixed-window rate limiter
// ---------------------------------------------------------------------------

function makeRateLimiter(cfg: RateLimitConfig | false, now: () => number) {
  const buckets = new Map<string, { windowStart: number; count: number }>();
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (cfg === false) return next();
    const key = req.ip ?? req.socket.remoteAddress ?? "unknown";
    const t = now();
    const cur = buckets.get(key);
    if (!cur || t - cur.windowStart >= cfg.windowMs) {
      buckets.set(key, { windowStart: t, count: 1 });
      return next();
    }
    cur.count += 1;
    if (cur.count > cfg.max) {
      return next(new HttpError(429, "rate_limited"));
    }
    return next();
  };
}

function enforceSameOrigin(req: Request, _res: Response, next: NextFunction): void {
  if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") return next();
  const origin = req.headers.origin;
  if (!origin) return next(); // non-browser / curl / fetch without Origin header
  const host = req.headers.host;
  if (!host) return next(new HttpError(403, "cross_origin_forbidden"));
  try {
    const parsed = new URL(origin);
    if (parsed.host !== host) return next(new HttpError(403, "cross_origin_forbidden"));
  } catch {
    return next(new HttpError(403, "cross_origin_forbidden"));
  }
  return next();
}

function requireStudySession(ctx: AppContext, req: Request): string {
  const cookies = parseCookies(req.headers.cookie);
  const sid = cookies[ctx.config.sessionCookieName];
  if (!sid) throw new HttpError(401, "unauthorized");
  return sid;
}

function readGameIdentity(ctx: AppContext, req: Request, required: boolean): GameIdentity | null {
  const cookies = parseCookies(req.headers.cookie);
  const coded = cookies[ctx.config.gameCookieName];
  const demo = cookies[ctx.config.demoCookieName];
  // Explicitly reject study cookies when attempting to access game endpoints without game auth
  if (coded) {
    const hash = sha256Hex(coded);
    const row = ctx.db
      .prepare(`SELECT player_id FROM game_players WHERE game_code_hash = ?`)
      .get(hash) as unknown as { player_id: string } | undefined;
    // Also support direct player_id stored inside the signed cookie? Use player_id directly for cookie lookup!
    if (row) return { kind: "coded", player_id: row.player_id };
    const byId = ctx.db
      .prepare(`SELECT player_id FROM game_players WHERE player_id = ?`)
      .get(coded) as unknown as { player_id: string } | undefined;
    if (byId) return { kind: "coded", player_id: byId.player_id };
    throw new HttpError(401, "invalid_game_session");
  }
  if (demo) {
    const mode = ctx.demo.demo_sessions.get(demo);
    if (!mode) {
      throw new HttpError(401, "invalid_demo_session");
    }
    return { kind: "demo", demo_session_id: demo, mode };
  }
  if (required) throw new HttpError(401, "unauthorized");
  return null;
}

function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const res = schema.safeParse(body);
  if (!res.success) {
    throw new HttpError(400, "invalid_request", {
      issues: res.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  return res.data;
}

function requireAdminBearer(ctx: AppContext, req: Request): void {
  // Reject URL-based credentials strictly (architecture.md §3, verification B7)
  if (req.query.token !== undefined || req.query.admin_token !== undefined || req.query.key !== undefined) {
    throw new HttpError(401, "url_token_forbidden");
  }
  if (!ctx.config.adminToken) {
    throw new HttpError(401, "admin_unconfigured");
  }
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ")) {
    throw new HttpError(401, "unauthorized");
  }
  const supplied = auth.slice("Bearer ".length).trim();
  if (!supplied || !timingSafeEqualHex(supplied, ctx.config.adminToken)) {
    throw new HttpError(401, "unauthorized");
  }
}

export interface CreatedApp {
  app: Express;
  ctx: AppContext;
}

export function createApp(config: ServerConfig = {}, staticDir?: string): CreatedApp {
  const ctx = createContext(config);
  const app = express();

  app.disable("x-powered-by");

  // Health route (no study data, no cache needed)
  app.get("/api/health", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({
      ok: true,
      content_version: ctx.content.manifest.content_version,
      study_open: ctx.config.studyOpen,
    });
  });

  // Security headers + no-store + Origin check for all /api/* routes
  app.use("/api", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    next();
  });
  app.use("/api", enforceSameOrigin);
  app.use("/api", makeRateLimiter(ctx.config.rateLimit, ctx.now));
  app.use("/api", express.json({ limit: ctx.config.bodyLimitBytes, strict: true }));

  // Handle JSON syntax / payload-too-large errors explicitly
  app.use("/api", (err: unknown, _req: Request, _res: Response, next: NextFunction) => {
    if (err && typeof err === "object") {
      const e = err as { type?: string; status?: number };
      if (e.type === "entity.too.large" || e.status === 413) {
        return next(new HttpError(413, "payload_too_large"));
      }
      if (e.type === "entity.parse.failed" || (e instanceof SyntaxError && e.status === 400)) {
        return next(new HttpError(400, "malformed_json"));
      }
    }
    return next(err);
  });

  // ---- Study routes (architecture.md §4) ----

  app.post(
    "/api/sessions",
    makeRateLimiter(ctx.config.sessionCreateRateLimit, ctx.now),
    (req, res, next) => {
      try {
        const body = parseBody(sessionSchema, req.body);
        const result = enrollOrResume(ctx, body);
        res.setHeader(
          "Set-Cookie",
          serializeCookie(ctx.config.sessionCookieName, result.session_id, {
            httpOnly: true,
            secure: ctx.config.cookieSecure,
            sameSite: "Lax",
            path: "/",
          }),
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  app.get("/api/sessions/:id/next", (req, res, next) => {
    try {
      const sid = requireStudySession(ctx, req);
      if (req.params.id !== sid) throw new HttpError(403, "foreign_session");
      const now = ctx.now();
      const computed = writeTx(ctx, () => {
        const info = computeNextInfo(ctx, sid, now);
        if (info.derived.persistIncomplete) {
          persistDerivedIncomplete(ctx.db, sid, info.derived);
        }
        return info.next;
      });
      res.json(computed);
    } catch (err) {
      next(err);
    }
  });

  app.get("/api/cases/:id", (req, res, next) => {
    try {
      const sid = requireStudySession(ctx, req);
      const caseId = req.params.id;
      const now = ctx.now();
      const view = writeTx(ctx, () => {
        const info = computeNextInfo(ctx, sid, now);
        if (info.derived.persistIncomplete) {
          persistDerivedIncomplete(ctx.db, sid, info.derived);
        }
        return getCurrentCaseView(ctx, sid, caseId, now);
      });
      res.json(view);
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/events", (req, res, next) => {
    try {
      const sid = requireStudySession(ctx, req);
      const body = parseBody(studyEventsSchema, req.body) as EventsRequest;
      const receipt = processEvents(ctx, sid, body);
      res.json(receipt);
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/responses", (req, res, next) => {
    try {
      const sid = requireStudySession(ctx, req);
      const body = parseBody(studyResponseSchema, req.body) as ResponseRequest;
      const receipt = processResponse(ctx, sid, body);
      res.json(receipt);
    } catch (err) {
      next(err);
    }
  });

  app.get("/api/export.zip", (req, res, next) => {
    try {
      requireAdminBearer(ctx, req);
      const snap = buildExportSnapshot(ctx);
      res.setHeader("Content-Type", "application/zip");
      res.setHeader("Content-Disposition", 'attachment; filename="export.zip"');
      res.send(snap.zip);
    } catch (err) {
      next(err);
    }
  });

  // ---- Game routes (architecture.md §6, isolated from study credentials) ----

  app.post("/api/game/sessions", (req, res, next) => {
    try {
      const body = parseBody(gameSessionSchema, req.body);
      const { identity, response } = startOrResumeGameSession(ctx, body);
      if (identity.kind === "coded") {
        // Clear any demo cookie and set coded game cookie (player_id; never raw game code)
        res.setHeader("Set-Cookie", [
          serializeCookie(ctx.config.gameCookieName, identity.player_id, {
            httpOnly: true,
            secure: ctx.config.cookieSecure,
            sameSite: "Lax",
            path: "/",
          }),
          serializeCookie(ctx.config.demoCookieName, "", {
            httpOnly: true,
            secure: ctx.config.cookieSecure,
            sameSite: "Lax",
            path: "/",
            maxAgeSeconds: 0,
          }),
        ]);
      } else {
        res.setHeader("Set-Cookie", [
          serializeCookie(ctx.config.demoCookieName, identity.demo_session_id, {
            httpOnly: true,
            secure: ctx.config.cookieSecure,
            sameSite: "Lax",
            path: "/",
          }),
          serializeCookie(ctx.config.gameCookieName, "", {
            httpOnly: true,
            secure: ctx.config.cookieSecure,
            sameSite: "Lax",
            path: "/",
            maxAgeSeconds: 0,
          }),
        ]);
      }
      res.json(response);
    } catch (err) {
      next(err);
    }
  });

  app.get("/api/game/map", (req, res, next) => {
    try {
      const identity = readGameIdentity(ctx, req, false);
      res.json(getGameMap(ctx, identity));
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/game/runs", (req, res, next) => {
    try {
      const identity = readGameIdentity(ctx, req, true)!;
      const body = parseBody(gameRunCreateSchema, req.body);
      res.json(createOrResumeRun(ctx, identity, body));
    } catch (err) {
      next(err);
    }
  });

  app.get("/api/game/runs/:id", (req, res, next) => {
    try {
      const identity = readGameIdentity(ctx, req, true)!;
      res.json(getGameRunView(ctx, identity, req.params.id));
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/game/runs/:id/events", (req, res, next) => {
    try {
      const identity = readGameIdentity(ctx, req, true)!;
      const body = parseBody(gameEventsSchema, req.body) as GameEventsRequest;
      res.json(processGameEvents(ctx, identity, req.params.id, body));
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/game/runs/:id/responses", (req, res, next) => {
    try {
      const identity = readGameIdentity(ctx, req, true)!;
      const body = parseBody(gameResponseSchema, req.body) as GameResponseRequest;
      res.json(processGameResponse(ctx, identity, req.params.id, body));
    } catch (err) {
      next(err);
    }
  });

  // 404 for unknown API routes
  app.use("/api", (_req, _res, next) => {
    next(new HttpError(404, "not_found"));
  });

  // Serve static production web build if present (same origin)
  const webDist = staticDir ?? process.env.WEB_DIST ?? join(process.cwd(), "web", "dist");
  if (existsSync(webDist)) {
    app.use(express.static(webDist));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(join(webDist, "index.html"));
    });
  } else {
    ctx.config.logger.warn(`static web build not found at ${webDist}; serving API only`);
  }

  // Error handler (never leaks secrets or stack traces)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.code, ...(err.details ? { details: err.details } : {}) });
      return;
    }
    ctx.config.logger.error(err instanceof Error ? err.message : "internal_error");
    res.status(500).json({ error: "internal_error" });
  });

  return { app, ctx };
}
