import { mkdtempSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { engine } from "../src/engine.js";
import { ENROLLMENT_HEADER, EXPORT_HEADER } from "../src/export.js";
import { seededRandom, sha256Hex } from "../src/util.js";
import type { Case, ServerConfig } from "../src/index.js";

const ADMIN_TOKEN = "test-admin-secret-token-2026";
const START_TIME = Date.parse("2026-12-20T12:00:00.000Z");

/** Parse a minimal store-method ZIP created by server/src/zip.ts. */
function unzipFiles(buf: Buffer): Record<string, string> {
  const out: Record<string, string> = {};
  let offset = 0;
  while (offset + 30 <= buf.length && buf.readUInt32LE(offset) === 0x04034b50) {
    const compSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const name = buf.subarray(offset + 30, offset + 30 + nameLen).toString("utf8");
    const dataStart = offset + 30 + nameLen + extraLen;
    out[name] = buf.subarray(dataStart, dataStart + compSize).toString("utf8");
    offset = dataStart + compSize;
  }
  return out;
}

class Client {
  cookie = "";
  constructor(private readonly baseUrl: string) {}

  async req(
    method: string,
    path: string,
    opts: { body?: unknown; rawBody?: string; headers?: Record<string, string>; cookie?: string } = {},
  ): Promise<{ status: number; headers: Headers; json: any; buf: Buffer }> {
    const headers: Record<string, string> = { ...(opts.headers ?? {}) };
    const ck = opts.cookie ?? this.cookie;
    if (ck) headers.cookie = ck;
    let bodyStr: string | undefined;
    if (opts.rawBody !== undefined) {
      headers["content-type"] = headers["content-type"] ?? "application/json";
      bodyStr = opts.rawBody;
    } else if (opts.body !== undefined) {
      headers["content-type"] = headers["content-type"] ?? "application/json";
      bodyStr = JSON.stringify(opts.body);
    }
    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers,
      body: bodyStr,
    });
    const setCookies = res.headers.getSetCookie();
    if (setCookies.length > 0 && opts.cookie === undefined) {
      const merged = new Map<string, string>();
      for (const pair of this.cookie.split(";").map((s) => s.trim()).filter(Boolean)) {
        const eq = pair.indexOf("=");
        if (eq > 0) merged.set(pair.slice(0, eq), pair.slice(eq + 1));
      }
      for (const sc of setCookies) {
        const first = sc.split(";")[0]!;
        const eq = first.indexOf("=");
        const k = first.slice(0, eq);
        const v = first.slice(eq + 1);
        if (!v || /max-age=0/i.test(sc)) merged.delete(k);
        else merged.set(k, v);
      }
      this.cookie = [...merged.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
    }
    const buf = Buffer.from(await res.arrayBuffer());
    let json: any = null;
    if ((res.headers.get("content-type") ?? "").includes("application/json") && buf.length > 0) {
      json = JSON.parse(buf.toString("utf8"));
    }
    return { status: res.status, headers: res.headers, json, buf };
  }
}

interface RunningServer {
  baseUrl: string;
  server: Server;
  ctx: ReturnType<typeof createApp>["ctx"];
  nowRef: { value: number };
  close: () => Promise<void>;
}

const cleanupQueue: Array<() => Promise<void>> = [];

afterEach(async () => {
  while (cleanupQueue.length > 0) {
    const fn = cleanupQueue.pop()!;
    await fn();
  }
});

async function startServer(opts: {
  invites?: string[];
  dbPath?: string;
  seed?: number;
  startTime?: number;
  adminToken?: string;
} = {}): Promise<RunningServer> {
  const nowRef = { value: opts.startTime ?? START_TIME };
  const invites = opts.invites ?? ["INVITE-1", "INVITE-2", "INVITE-3", "INVITE-4", "INVITE-5", "INVITE-6"];
  const config: ServerConfig = {
    dbPath: opts.dbPath ?? ":memory:",
    adminToken: opts.adminToken ?? ADMIN_TOKEN,
    inviteHashes: invites.map((c) => sha256Hex(c)),
    now: () => nowRef.value,
    rng: seededRandom(opts.seed ?? 12345),
    rateLimit: false,
    sessionCreateRateLimit: false,
  };
  const { app, ctx } = createApp(config);
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  let closed = false;
  const close = async (): Promise<void> => {
    if (closed) return;
    closed = true;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    ctx.db.close();
  };
  cleanupQueue.push(close);
  return { baseUrl, server, ctx, nowRef, close };
}

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "tth-srv-test-"));
  cleanupQueue.push(async () => {
    rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

/** Helper: solve a case correctly by looking up private key in ctx (test harness only). */
function pickCorrectTokens(
  ctx: RunningServer["ctx"],
  kase: Case,
  options: { headline: { token: string; text: string }[]; limitation: { token: string; text: string }[] },
): { comparison: "overall" | "by_level"; numbers: [string, string]; headline: string; limitation: string } {
  const rendered = ctx.engine.renderOptions(kase);
  const hText = rendered.headlineOptions[kase.answerKey.headline]!;
  const lText = rendered.evidenceOptions[kase.answerKey.limitation]!;
  const hTok = options.headline.find((o) => o.text === hText)!.token;
  const lTok = options.limitation.find((o) => o.text === lText)!.token;
  return {
    comparison: kase.answerKey.comparison,
    numbers: [kase.answerKey.numbers[0], kase.answerKey.numbers[1]],
    headline: hTok,
    limitation: lTok,
  };
}

/** Complete the minimum 2 swaps to solve L2-1 (main-coaching): (7,30) -> (8,31). */
async function solveMainEditor(c: Client, phase: "practice", seqStart: number, reqPrefix: string): Promise<number> {
  const ev = await c.req("POST", "/api/events", {
    body: {
      phase,
      case_id: "main-coaching",
      expected_seq: seqStart,
      request_id: `${reqPrefix}-moves`,
      actions: [
        { type: "move", program: "A", passFrom: "fnd", passTo: "adv" },
        { type: "move", program: "B", passFrom: "fnd", passTo: "adv" },
      ],
    },
  });
  expect(ev.status).toBe(200);
  return ev.json.last_seq;
}

/** Walk a study participant through all 10 core responses (+ optional 3 delayed). */
async function completeStudyPath(
  srv: RunningServer,
  invite: string,
  opts: { withDelayed?: boolean; reqPrefix?: string } = {},
): Promise<{ client: Client; sessionId: string; condition: string; formOrder: string; coreCount: number; delayedCount: number }> {
  const c = new Client(srv.baseUrl);
  const prefix = opts.reqPrefix ?? invite;
  const enroll = await c.req("POST", "/api/sessions", {
    body: { participant_code: invite, consent_version: "pilot-consent-v1", consent_accepted: true },
  });
  expect(enroll.status).toBe(200);
  const { session_id: sessionId, condition, form_order: formOrder } = enroll.json;

  let coreCount = 0;
  let delayedCount = 0;

  for (let guard = 0; guard < 20; guard += 1) {
    const nextRes = await c.req("GET", `/api/sessions/${sessionId}/next`);
    expect(nextRes.status).toBe(200);
    const next = nextRes.json;
    if (next.status === "waiting" || next.status === "complete") break;
    expect(next.status).toBe("active");

    let seq = next.last_seq as number;
    const isMain = next.phase === "practice" && next.case_id === "main-coaching";

    // Open case
    const openRes = await c.req("POST", "/api/events", {
      body: {
        phase: next.phase,
        case_id: next.case_id,
        expected_seq: seq,
        request_id: `${prefix}-${guard}-open`,
        actions: [{ type: "case_open" }],
      },
    });
    expect(openRes.status).toBe(200);
    seq = openRes.json.last_seq;

    const viewRes = await c.req("GET", `/api/cases/${next.case_id}`);
    expect(viewRes.status).toBe(200);
    const view = viewRes.json;

    // B1 leak assertions: no answer keys / canonical indices / goal_met in payload
    const rawStr = JSON.stringify(view);
    expect(rawStr).not.toContain("answerKey");
    expect(rawStr).not.toContain("canonical_index");
    expect(rawStr).not.toContain("solutions");
    expect(rawStr).not.toContain("goal_met");
    if (condition === "editor") {
      expect(view.worked_example).toBeUndefined();
      expect(rawStr).not.toContain("controlEnd");
    } else if (isMain) {
      expect(view.worked_example?.controlEnd).toBeDefined();
    }

    if (isMain && condition === "editor") {
      seq = await solveMainEditor(c, "practice", seq, `${prefix}-${guard}`);
    } else if (next.phase !== "practice") {
      const br = await c.req("POST", "/api/events", {
        body: {
          phase: next.phase,
          case_id: next.case_id,
          expected_seq: seq,
          request_id: `${prefix}-${guard}-bd`,
          actions: [{ type: "breakdown_open" }],
        },
      });
      expect(br.status).toBe(200);
      seq = br.json.last_seq;
    }

    const kase = srv.ctx.content.cases.get(next.case_id)!;
    const commit = pickCorrectTokens(srv.ctx, kase, view.options);
    const respRes = await c.req("POST", "/api/responses", {
      body: {
        phase: next.phase,
        case_id: next.case_id,
        expected_seq: seq,
        request_id: `${prefix}-${guard}-resp`,
        commit,
      },
    });
    expect(respRes.status).toBe(200);
    expect(respRes.json.accepted).toBe(true);

    if (next.phase === "practice") {
      expect(respRes.json.feedback).toBeDefined();
      if (isMain) {
        expect(respRes.json.feedback.total).toBe(4);
      } else {
        // Guided transfers return shared explanation only (no score/key leak)
        expect(respRes.json.feedback.answer_key).toBeUndefined();
        expect(respRes.json.feedback.total).toBeUndefined();
      }
      coreCount += 1;
    } else if (next.phase === "delayed") {
      expect(respRes.json.feedback).toBeUndefined();
      delayedCount += 1;
    } else {
      expect(respRes.json.feedback).toBeUndefined();
      coreCount += 1;
    }

    if (respRes.json.next.status === "waiting" && opts.withDelayed) {
      // Advance clock exactly 48 hours from post completion
      srv.nowRef.value = Date.parse(respRes.json.next.available_at);
    } else if (respRes.json.next.status === "waiting" || respRes.json.next.status === "complete") {
      break;
    }
  }

  return { client: c, sessionId, condition, formOrder, coreCount, delayedCount };
}

/** BFS solver (test harness only) to find shortest swap sequence satisfying a build goal. */
function findShortestSwaps(
  ctx: RunningServer["ctx"],
  kase: Case,
): Array<{ program: "A" | "B"; passFrom: string; passTo: string }> {
  if (kase.kind !== "build") return [];
  const start = ctx.engine.initialState(kase);
  if (ctx.engine.checkGoal(start, kase.goal).met) return [];
  const levelIds = kase.levels.map((l) => l.id);
  const key = (s: typeof start) =>
    levelIds.map((id) => `${s.cells.A[id]!.passes}:${s.cells.A[id]!.size}|${s.cells.B[id]!.passes}:${s.cells.B[id]!.size}`).join(";");
  const seen = new Set<string>([key(start)]);
  const queue: Array<{ state: typeof start; path: Array<{ program: "A" | "B"; passFrom: string; passTo: string }> }> = [
    { state: start, path: [] },
  ];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur.path.length >= 12) continue;
    for (const program of ["A", "B"] as const) {
      for (const passFrom of levelIds) {
        for (const passTo of levelIds) {
          if (passFrom === passTo) continue;
          const res = ctx.engine.applyMove(cur.state, { program, passFrom, passTo });
          if (!res.ok) continue;
          const k = key(res.state);
          if (seen.has(k)) continue;
          seen.add(k);
          const nextPath = [...cur.path, { program, passFrom, passTo }];
          if (ctx.engine.checkGoal(res.state, kase.goal).met) return nextPath;
          queue.push({ state: res.state, path: nextPath });
        }
      }
    }
  }
  throw new Error(`No BFS solution found for ${kase.id}`);
}

describe("Backend B1-B9a (real @tth/engine + node:sqlite + fetch)", () => {
  it("B8 + B1 + B4: completes full 10 core + 3 delayed path in all 4 cells, enforces 48h-1ms vs 48h gate, no key leaks, future case 403, direct engine score parity", async () => {
    const srv = await startServer({ invites: ["C1", "C2", "C3", "C4"], seed: 42 });
    const cells = new Set<string>();
    const sessions: Array<{ client: Client; sessionId: string; condition: string; formOrder: string; coreCount: number; availableAt: number }> = [];

    // Phase 1: complete all 4 cores BEFORE advancing clock 48h (stays well inside study_close_at)
    for (const code of ["C1", "C2", "C3", "C4"]) {
      const done = await completeStudyPath(srv, code, { withDelayed: false });
      expect(done.coreCount).toBe(10);
      expect(done.delayedCount).toBe(0);
      cells.add(`${done.condition}|${done.formOrder}`);

      const waiting = await done.client.req("GET", `/api/sessions/${done.sessionId}/next`);
      expect(waiting.status).toBe(200);
      expect(waiting.json.status).toBe("waiting");
      const availMs = Date.parse(waiting.json.available_at);

      // B1: future delayed case refused before 48h release (409 delayed_locked)
      const earlyDelayed = await done.client.req("GET", "/api/cases/d1-colleges");
      expect(earlyDelayed.status).toBe(409);
      expect(earlyDelayed.json.error).toBe("delayed_locked");

      sessions.push({ ...done, availableAt: availMs });
    }
    // B2: complete aligned block of 4 fills all 4 (condition x form_order) cells exactly once
    expect(cells.size).toBe(4);

    // B8 boundary: 48h - 1ms MUST still be waiting and refuse delayed access
    const latestAvail = Math.max(...sessions.map((s) => s.availableAt));
    srv.nowRef.value = latestAvail - 1;
    const lastSess = sessions[sessions.length - 1]!;
    const stillWaiting = await lastSess.client.req("GET", `/api/sessions/${lastSess.sessionId}/next`);
    expect(stillWaiting.json.status).toBe("waiting");
    const earlyDelayed2 = await lastSess.client.req("GET", "/api/cases/d1-colleges");
    expect(earlyDelayed2.status).toBe(409);
    expect(earlyDelayed2.json.error).toBe("delayed_locked");
    expect(
      (
        await lastSess.client.req("POST", "/api/events", {
          body: { phase: "delayed", case_id: "d1-colleges", expected_seq: stillWaiting.json.last_seq, request_id: "early-d1", actions: [{ type: "case_open" }] },
        })
      ).status,
    ).toBe(409);

    // Advance clock to exact 48h mark -> all 4 delayed forms unlock
    srv.nowRef.value = latestAvail;
    for (const s of sessions) {
      let delayedCount = 0;
      for (let guard = 0; guard < 5; guard += 1) {
        const nextRes = await s.client.req("GET", `/api/sessions/${s.sessionId}/next`);
        expect(nextRes.status).toBe(200);
        const next = nextRes.json;
        if (next.status === "complete") break;
        expect(next.status).toBe("active");
        expect(next.phase).toBe("delayed");
        const op = await s.client.req("POST", "/api/events", {
          body: { phase: "delayed", case_id: next.case_id, expected_seq: next.last_seq, request_id: `${s.sessionId}-do-${guard}`, actions: [{ type: "case_open" }] },
        });
        expect(op.status).toBe(200);
        const view = (await s.client.req("GET", `/api/cases/${next.case_id}`)).json;
        const commit = pickCorrectTokens(srv.ctx, srv.ctx.content.cases.get(next.case_id)!, view.options);
        const rp = await s.client.req("POST", "/api/responses", {
          body: { phase: "delayed", case_id: next.case_id, expected_seq: op.json.last_seq, request_id: `${s.sessionId}-dr-${guard}`, commit },
        });
        expect(rp.status).toBe(200);
        expect(rp.json.feedback).toBeUndefined();
        delayedCount += 1;
      }
      expect(delayedCount).toBe(3);

      // Direct engine score check for every stored response (B4)
      const rows = srv.ctx.db
        .prepare(`SELECT case_id, commit_json, item_scores, total FROM responses WHERE session_id = ?`)
        .all(s.sessionId) as unknown as { case_id: string; commit_json: string; item_scores: string; total: number }[];
      expect(rows).toHaveLength(13);
      for (const r of rows) {
        const kase = srv.ctx.content.cases.get(r.case_id)!;
        const direct = engine.scoreCommit(JSON.parse(r.commit_json), kase.answerKey);
        expect(r.total).toBe(direct.total);
        expect(JSON.parse(r.item_scores)).toEqual({
          comparison: direct.comparison,
          numbers: direct.numbers,
          headline: direct.headline,
          limitation: direct.limitation,
        });
      }
    }
  });

  it("B3 + B7: declined consent creates no row; resume preserves state/order across SQLite restart; different seeds shuffle within form; admin auth rejects missing/wrong/URL tokens", async () => {
    const dir = makeTempDir();
    const dbPath = join(dir, "pilot.sqlite");

    // Seed 1 vs Seed 2 produce distinct test order permutations
    const sA = await startServer({ invites: ["ORDER-1", "ORDER-2"], seed: 101, dbPath });
    const cDeclined = new Client(sA.baseUrl);
    const decl = await cDeclined.req("POST", "/api/sessions", {
      body: {
        participant_code: "ORDER-1",
        consent_version: "pilot-consent-v1",
        consent_accepted: false,
      },
    });
    expect(decl.status).toBe(403);
    expect((sA.ctx.db.prepare(`SELECT COUNT(*) AS n FROM sessions`).get() as { n: number }).n).toBe(0);

    const c1 = new Client(sA.baseUrl);
    const enr = await c1.req("POST", "/api/sessions", {
      body: {
        participant_code: "ORDER-1",
        consent_version: "pilot-consent-v1",
        consent_accepted: true,
      },
    });
    expect(enr.status).toBe(200);
    const n1 = await c1.req("GET", `/api/sessions/${enr.json.session_id}/next`);
    const v1 = await c1.req("GET", `/api/cases/${n1.json.case_id}`);
    expect(v1.status).toBe(200);
    // B1: unassigned / future practice case refused
    expect((await c1.req("GET", "/api/cases/main-coaching")).status).toBe(403);

    // Close and reopen SQLite from disk (restart simulation!)
    await sA.close();
    const sB = await startServer({ invites: ["ORDER-1", "ORDER-2"], seed: 999, dbPath });
    const c1b = new Client(sB.baseUrl);
    const resumed = await c1b.req("POST", "/api/sessions", {
      body: {
        participant_code: "ORDER-1",
        consent_version: "pilot-consent-v1",
        consent_accepted: true,
      },
    });
    expect(resumed.status).toBe(200);
    expect(resumed.json.session_id).toBe(enr.json.session_id);
    expect(resumed.json.condition).toBe(enr.json.condition);
    expect(resumed.json.form_order).toBe(enr.json.form_order);
    const n2 = await c1b.req("GET", `/api/sessions/${enr.json.session_id}/next`);
    expect(n2.json.case_id).toBe(n1.json.case_id);
    const v2 = await c1b.req("GET", `/api/cases/${n2.json.case_id}`);
    expect(v2.json.options).toEqual(v1.json.options); // option order preserved on resume!

    // B7 admin auth checks
    const admin = new Client(sB.baseUrl);
    expect((await admin.req("GET", "/api/export.zip")).status).toBe(401);
    expect((await admin.req("GET", "/api/export.zip", { headers: { authorization: "Bearer wrong" } })).status).toBe(401);
    expect((await admin.req("GET", `/api/export.zip?token=${ADMIN_TOKEN}`)).status).toBe(401);
    const okZip = await admin.req("GET", "/api/export.zip", { headers: { authorization: `Bearer ${ADMIN_TOKEN}` } });
    expect(okZip.status).toBe(200);
    const files = unzipFiles(okZip.buf);
    expect(files["export.csv"]).toBeDefined();
    expect(files["enrollment.csv"]).toBeDefined();

    // Check foreign session rejected (B1)
    const cOther = new Client(sB.baseUrl);
    const enr2 = await cOther.req("POST", "/api/sessions", {
      body: {
        participant_code: "ORDER-2",
        consent_version: "pilot-consent-v1",
        consent_accepted: true,
      },
    });
    expect(enr2.status).toBe(200);
    expect((await cOther.req("GET", `/api/sessions/${enr.json.session_id}/next`)).status).toBe(403);

    // B3: distinct seeds produce at least one different within-form order across seeds
    const orders = new Set<string>();
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const s = await startServer({ invites: ["SD-1"], seed });
      const cl = new Client(s.baseUrl);
      await cl.req("POST", "/api/sessions", { body: { participant_code: "SD-1", consent_version: "pilot-consent-v1", consent_accepted: true } });
      const row = s.ctx.db.prepare(`SELECT test_order_json FROM sessions`).get() as { test_order_json: string };
      orders.add(row.test_order_json);
    }
    expect(orders.size).toBeGreaterThan(1);
  });

  it("B4 + B6: neutral retry on unmet build, malformed/oversized/unknown/cross-origin rejected, idempotent retry vs conflict", async () => {
    const srv = await startServer({ invites: ["E1", "E2", "E3", "E4"], seed: 7 });
    // Pick an editor participant
    let c = new Client(srv.baseUrl);
    let enr: any = null;
    for (const code of ["E1", "E2", "E3", "E4"]) {
      const candidate = new Client(srv.baseUrl);
      const r = await candidate.req("POST", "/api/sessions", {
        body: {
          participant_code: code,
          consent_version: "pilot-consent-v1",
          consent_accepted: true,
        },
      });
      expect(r.status).toBe(200);
      if (r.json.condition === "editor") {
        c = candidate;
        enr = r.json;
        break;
      }
    }
    expect(enr).not.toBeNull();

    // B6: malformed JSON, unknown fields (forged score), oversized payload, cross-origin POST, forged server events
    expect((await c.req("POST", "/api/sessions", { rawBody: "{bad json" })).status).toBe(400);
    expect((await c.req("POST", "/api/sessions", { body: { participant_code: "E1", consent_version: "pilot-consent-v1", consent_accepted: true, score: 4 } })).status).toBe(400);
    expect((await c.req("POST", "/api/events", { rawBody: `"${"x".repeat(40_000)}"` })).status).toBe(413);
    expect((await c.req("POST", "/api/events", { body: {}, headers: { origin: "https://evil.example" } })).status).toBe(403);
    for (const forgedType of ["hint_shown", "move_rejected", "commit_submit", "attempt_rejected"]) {
      expect(
        (
          await c.req("POST", "/api/events", {
            body: { phase: "pre", case_id: "a1-airlines", expected_seq: 0, request_id: `forge-${forgedType}`, actions: [{ type: forgedType }] },
          })
        ).status,
      ).toBe(400);
    }

    // Advance through pre (3 items)
    for (let i = 0; i < 3; i += 1) {
      const n = (await c.req("GET", `/api/sessions/${enr.session_id}/next`)).json;
      const op = await c.req("POST", "/api/events", {
        body: { phase: n.phase, case_id: n.case_id, expected_seq: n.last_seq, request_id: `pre-open-${i}`, actions: [{ type: "case_open" }] },
      });
      const v = (await c.req("GET", `/api/cases/${n.case_id}`)).json;
      const k = srv.ctx.content.cases.get(n.case_id)!;
      const commit = pickCorrectTokens(srv.ctx, k, v.options);

      // Forged score field inside commit rejected (400)
      const forged = await c.req("POST", "/api/responses", {
        body: { phase: n.phase, case_id: n.case_id, expected_seq: op.json.last_seq, request_id: `forged-${i}`, commit: { ...commit, total: 4 } },
      });
      expect(forged.status).toBe(400);

      // Submit valid response and test idempotent retry + altered-payload conflict
      const body = { phase: n.phase, case_id: n.case_id, expected_seq: op.json.last_seq, request_id: `pre-resp-${i}`, commit };
      const r1 = await c.req("POST", "/api/responses", { body });
      expect(r1.status).toBe(200);
      const rRetry = await c.req("POST", "/api/responses", { body });
      expect(rRetry.status).toBe(200);
      expect(rRetry.json).toEqual(r1.json);
      const rConflict = await c.req("POST", "/api/responses", {
        body: { ...body, commit: { ...commit, comparison: commit.comparison === "overall" ? "by_level" : "overall" } },
      });
      expect(rConflict.status).toBe(409);
    }

    // Main-coaching: GET before case_open must be rejected (409 case_open_required)
    expect((await c.req("GET", "/api/cases/main-coaching")).status).toBe(409);
    const nMain = (await c.req("GET", `/api/sessions/${enr.session_id}/next`)).json;
    const opMain = await c.req("POST", "/api/events", {
      body: { phase: "practice", case_id: "main-coaching", expected_seq: nMain.last_seq, request_id: "main-open", actions: [{ type: "case_open" }] },
    });
    expect(opMain.status).toBe(200);
    expect(opMain.json.main_deadline_at).toBeDefined();

    const vMain = (await c.req("GET", "/api/cases/main-coaching")).json;
    const mainCase = srv.ctx.content.cases.get("main-coaching")!;
    const mainCommit = pickCorrectTokens(srv.ctx, mainCase, vMain.options);

    // Unmet build attempt triggers neutral retry (attempt_rejected, NO score/key/solution)
    const unmet = await c.req("POST", "/api/responses", {
      body: { phase: "practice", case_id: "main-coaching", expected_seq: opMain.json.last_seq, request_id: "unmet-1", commit: mainCommit },
    });
    expect(unmet.status).toBe(200);
    expect(unmet.json.accepted).toBe(false);
    expect(unmet.json.retry).toBe(true);
    expect(unmet.json.feedback).toBeUndefined();
    expect(JSON.stringify(unmet.json)).not.toContain("answer_key");
  });

  it("B8a + B8b: 600s main cutoff (599,999 ok, retry survives expiry, 600,000 times out), zero-response enrollment, delayed_missing", async () => {
    const srv = await startServer({ invites: ["T1", "T2", "T3", "T4", "T5"], seed: 3 });

    // Helper: advance any invite to opened main-coaching
    const openMain = async (code: string) => {
      const c = new Client(srv.baseUrl);
      const enrRes = await c.req("POST", "/api/sessions", {
        body: { participant_code: code, consent_version: "pilot-consent-v1", consent_accepted: true },
      });
      expect(enrRes.status).toBe(200);
      const enr = enrRes.json;
      for (let i = 0; i < 3; i += 1) {
        const n = (await c.req("GET", `/api/sessions/${enr.session_id}/next`)).json;
        const op = (
          await c.req("POST", "/api/events", {
            body: { phase: n.phase, case_id: n.case_id, expected_seq: n.last_seq, request_id: `${code}-po-${i}`, actions: [{ type: "case_open" }] },
          })
        ).json;
        const v = (await c.req("GET", `/api/cases/${n.case_id}`)).json;
        const commit = pickCorrectTokens(srv.ctx, srv.ctx.content.cases.get(n.case_id)!, v.options);
        await c.req("POST", "/api/responses", {
          body: { phase: n.phase, case_id: n.case_id, expected_seq: op.last_seq, request_id: `${code}-pr-${i}`, commit },
        });
      }
      const nMain = (await c.req("GET", `/api/sessions/${enr.session_id}/next`)).json;
      const openTs = srv.nowRef.value;
      const opMain = (
        await c.req("POST", "/api/events", {
          body: { phase: "practice", case_id: "main-coaching", expected_seq: nMain.last_seq, request_id: `${code}-mo`, actions: [{ type: "case_open" }] },
        })
      ).json;
      let seq = opMain.last_seq as number;
      if (enr.condition === "editor") {
        seq = await solveMainEditor(c, "practice", seq, `${code}-ms`);
      }
      const vMain = (await c.req("GET", "/api/cases/main-coaching")).json;
      const commit = pickCorrectTokens(srv.ctx, srv.ctx.content.cases.get("main-coaching")!, vMain.options);
      return { c, sessionId: enr.session_id, openTs, seq, commit };
    };

    // T1: commit at 599,999 ms succeeds; exact retry AFTER expiry survives!
    const t1 = await openMain("T1");
    srv.nowRef.value = t1.openTs + 599_999;
    const bodyT1 = { phase: "practice", case_id: "main-coaching", expected_seq: t1.seq, request_id: "t1-main-commit", commit: t1.commit };
    const rOk = await t1.c.req("POST", "/api/responses", { body: bodyT1 });
    expect(rOk.status).toBe(200);
    expect(rOk.json.accepted).toBe(true);
    srv.nowRef.value = t1.openTs + 700_000;
    const rRetry = await t1.c.req("POST", "/api/responses", { body: bodyT1 });
    expect(rRetry.status).toBe(200);
    expect(rRetry.json.accepted).toBe(true);

    // T2: commit at EXACTLY 600,000 ms is rejected & persisted as incomplete/main_timeout
    const t2 = await openMain("T2");
    srv.nowRef.value = t2.openTs + 600_000;
    const rLate = await t2.c.req("POST", "/api/responses", {
      body: { phase: "practice", case_id: "main-coaching", expected_seq: t2.seq, request_id: "t2-late", commit: t2.commit },
    });
    expect(rLate.status).toBe(409);
    expect(rLate.json.error).toBe("session_incomplete");
    expect(rLate.json.details.reason).toBe("main_timeout");
    const nAfter = await t2.c.req("GET", `/api/sessions/${t2.sessionId}/next`);
    expect(nAfter.json.status).toBe("incomplete");
    expect(nAfter.json.reason).toBe("main_timeout");

    // T3: enrolled participant who NEVER opens or submits
    const t3 = new Client(srv.baseUrl);
    await t3.req("POST", "/api/sessions", { body: { participant_code: "T3", consent_version: "pilot-consent-v1", consent_accepted: true } });

    // T4: completes core only (no delayed return)
    await completeStudyPath(srv, "T4", { withDelayed: false });

    // T5: disconnects after opening main-coaching; exported AFTER expiry without any client request
    const t5 = await openMain("T5");
    srv.nowRef.value = t5.openTs + 600_001;

    // Before study_close_at: T3 is active, T5 is derived main_timeout during export
    const zipBefore = await new Client(srv.baseUrl).req("GET", "/api/export.zip", { headers: { authorization: `Bearer ${ADMIN_TOKEN}` } });
    const filesBefore = unzipFiles(zipBefore.buf);
    expect(filesBefore["enrollment.csv"]!).toContain("active");
    const t5Row = filesBefore["enrollment.csv"]!.split("\n").find((l) => l.startsWith(`${t5.sessionId},`))!;
    expect(t5Row).toContain("main_timeout");
    expect(filesBefore["export.csv"]!.split("\n")[0]).toBe(EXPORT_HEADER.join(","));
    expect(filesBefore["enrollment.csv"]!.split("\n")[0]).toBe(ENROLLMENT_HEADER.join(","));

    // After study_close_at: T3 -> core_incomplete, T4 -> delayed_missing (immediate data retained)
    srv.nowRef.value = srv.ctx.content.manifest.study_close_at + 1000;
    const zipAfter = await new Client(srv.baseUrl).req("GET", "/api/export.zip", { headers: { authorization: `Bearer ${ADMIN_TOKEN}` } });
    const filesAfter = unzipFiles(zipAfter.buf);
    expect(filesAfter["enrollment.csv"]!).toContain("main_timeout");
    expect(filesAfter["enrollment.csv"]!).toContain("core_incomplete");
    expect(filesAfter["enrollment.csv"]!).toContain("delayed_missing");
  });

  it("B5: export refuses tampered scores in SQLite", async () => {
    const srv = await startServer({ invites: ["TAMPER1"] });
    const done = await completeStudyPath(srv, "TAMPER1", { withDelayed: false });
    // Tamper with a stored total in SQLite
    srv.ctx.db.prepare(`UPDATE responses SET total = 0 WHERE session_id = ? AND (case_id = 'a1-airlines' OR case_id = 'b1-treatments')`).run(done.sessionId);
    const res = await new Client(srv.baseUrl).req("GET", "/api/export.zip", { headers: { authorization: `Bearer ${ADMIN_TOKEN}` } });
    expect(res.status).toBe(500);
    expect(res.json.error).toBe("export_integrity_error");
  });

  it("B9 + B9a: coded game unlocks L1-L5, Level 5 withheld corrections + DB restart mid-final, star preservation on replay, judge_demo L2-1 isolation, study cookie rejected on game routes", async () => {
    const dir = makeTempDir();
    const dbPath = join(dir, "game.sqlite");
    const srv = await startServer({ invites: ["STUDY-ONLY"], dbPath });

    // Study cookie must not grant game run access
    const studyClient = new Client(srv.baseUrl);
    const stRes = await studyClient.req("POST", "/api/sessions", {
      body: { participant_code: "STUDY-ONLY", consent_version: "pilot-consent-v1", consent_accepted: true },
    });
    expect(stRes.status).toBe(200);
    expect((await studyClient.req("POST", "/api/game/runs", { body: { puzzle_id: "L1-1", request_id: "g1" } })).status).toBe(401);

    // Anonymous judge_demo: L2-1 allowed, other puzzles refused
    const judge = new Client(srv.baseUrl);
    expect((await judge.req("POST", "/api/game/sessions", { body: { mode: "demo" } })).status).toBe(200);
    expect((await judge.req("POST", "/api/game/runs", { body: { puzzle_id: "L1-1", request_id: "jd-bad", mode: "judge_demo" } })).status).toBe(403);
    const jdRun = await judge.req("POST", "/api/game/runs", { body: { puzzle_id: "L2-1", request_id: "jd-ok", mode: "judge_demo" } });
    expect(jdRun.status).toBe(200);
    expect(jdRun.json.judge_demo).toBe(true);
    const jdOpen = await judge.req("POST", `/api/game/runs/${jdRun.json.run_id}/events`, {
      body: { case_id: "main-coaching", expected_seq: 0, request_id: "jd-o", actions: [{ type: "case_open" }] },
    });
    const jdMv = await judge.req("POST", `/api/game/runs/${jdRun.json.run_id}/events`, {
      body: {
        case_id: "main-coaching",
        expected_seq: jdOpen.json.last_seq,
        request_id: "jd-m",
        actions: [
          { type: "move", program: "A", passFrom: "fnd", passTo: "adv" },
          { type: "move", program: "B", passFrom: "fnd", passTo: "adv" },
        ],
      },
    });
    const jdCommit = pickCorrectTokens(srv.ctx, srv.ctx.content.cases.get("main-coaching")!, jdRun.json.options);
    const jdResp = await judge.req("POST", `/api/game/runs/${jdRun.json.run_id}/responses`, {
      body: { case_id: "main-coaching", expected_seq: jdMv.json.last_seq, request_id: "jd-r", commit: jdCommit },
    });
    expect(jdResp.status).toBe(200);
    expect(jdResp.json.completed).toBe(true);
    expect(jdResp.json.stars).toBeUndefined(); // judge_demo awards no stars
    expect((srv.ctx.db.prepare(`SELECT COUNT(*) AS n FROM game_progress`).get() as { n: number }).n).toBe(0);

    // Coded player: locked Level 2 refused, judge_demo refused, complete Level 1 -> Level 2 unlocks
    const player = new Client(srv.baseUrl);
    const pSess = await player.req("POST", "/api/game/sessions", { body: { mode: "coded" } });
    expect(pSess.status).toBe(200);
    expect(pSess.json.game_code).toBeTruthy();
    expect((await player.req("POST", "/api/game/runs", { body: { puzzle_id: "L2-1", request_id: "jd-coded", mode: "judge_demo" } })).status).toBe(403);
    expect((await player.req("POST", "/api/game/runs", { body: { puzzle_id: "L2-1", request_id: "lock-l2" } })).status).toBe(403);

    // Complete L1-1, L1-2, L1-3 with 3 stars on L1-1, then progress through L2, L3, L4 to unlock L5
    const playAnyPuzzle = async (s: RunningServer, pl: Client, pid: string, openBd: boolean, wrongFirst: boolean) => {
      const rRes = await pl.req("POST", "/api/game/runs", { body: { puzzle_id: pid, request_id: `start-${pid}-${Math.random()}` } });
      expect(rRes.status).toBe(200);
      const r = rRes.json;
      let seq = r.last_seq as number;
      const op = (await pl.req("POST", `/api/game/runs/${r.run_id}/events`, {
        body: { case_id: r.case_id, expected_seq: seq, request_id: `op-${r.run_id}`, actions: [{ type: "case_open" }] },
      })).json;
      seq = op.last_seq;
      const kase = s.ctx.content.cases.get(r.case_id)!;
      if (kase.kind === "build") {
        const swaps = findShortestSwaps(s.ctx, kase);
        const mv = await pl.req("POST", `/api/game/runs/${r.run_id}/events`, {
          body: { case_id: r.case_id, expected_seq: seq, request_id: `mv-${r.run_id}`, actions: swaps.map((sw) => ({ type: "move", ...sw })) },
        });
        expect(mv.status).toBe(200);
        seq = mv.json.last_seq;
      } else if (openBd) {
        const bd = (await pl.req("POST", `/api/game/runs/${r.run_id}/events`, {
          body: { case_id: r.case_id, expected_seq: seq, request_id: `bd-${r.run_id}`, actions: [{ type: "breakdown_open" }] },
        })).json;
        seq = bd.last_seq;
      }
      const commit = pickCorrectTokens(s.ctx, kase, r.options);
      if (wrongFirst) {
        commit.comparison = commit.comparison === "overall" ? "by_level" : "overall";
        commit.numbers = ["A.overall", "B.overall"];
        commit.headline = r.options.headline.find((o: any) => o.token !== commit.headline).token;
        commit.limitation = r.options.limitation.find((o: any) => o.token !== commit.limitation).token;
      }
      const resp = (await pl.req("POST", `/api/game/runs/${r.run_id}/responses`, {
        body: { case_id: r.case_id, expected_seq: seq, request_id: `rp-${r.run_id}`, commit },
      })).json;
      return resp;
    };

    const l11 = await playAnyPuzzle(srv, player, "L1-1", true, false);
    expect(l11.stars).toEqual({ right_call: true, on_your_own: true, looked_first: true });
    // Replay L1-1 poorly -> first award MUST be preserved!
    await playAnyPuzzle(srv, player, "L1-1", false, true);
    await playAnyPuzzle(srv, player, "L1-2", true, false);
    await playAnyPuzzle(srv, player, "L1-3", true, false);

    const mapAfterL1 = (await player.req("GET", "/api/game/map")).json;
    expect(mapAfterL1.unlocked_levels).toContain("L2");
    expect(mapAfterL1.progress["L1-1"].right_call).toBe(true);
    expect(mapAfterL1.progress["L1-1"].looked_first).toBe(true);

    // Foreign player cannot read coded run
    const stranger = new Client(srv.baseUrl);
    await stranger.req("POST", "/api/game/sessions", { body: { mode: "coded" } });
    const l2Run = (await player.req("POST", "/api/game/runs", { body: { puzzle_id: "L2-1", request_id: "l2-start" } })).json;
    expect((await stranger.req("GET", `/api/game/runs/${l2Run.run_id}`)).status).toBe(403);

    // Finish L2, L3, L4 to unlock L5 (3-story final)
    for (const pid of ["L2-1", "L2-2", "L2-3", "L3-1", "L3-2", "L3-3", "L4-1", "L4-2", "L4-3"]) {
      const res = await playAnyPuzzle(srv, player, pid, true, false);
      expect(res.completed).toBe(true);
    }
    const mapAfterL4 = (await player.req("GET", "/api/game/map")).json;
    expect(mapAfterL4.unlocked_levels).toContain("L5");

    // Start L5: stories 1 & 2 MUST withhold corrections and stars
    const l5Start = (await player.req("POST", "/api/game/runs", { body: { puzzle_id: "L5", request_id: "l5-go" } })).json;
    expect(l5Start.story_count).toBe(3);

    const submitL5Story = async (s: RunningServer, pl: Client, runId: string, reqTag: string) => {
      const view = (await pl.req("GET", `/api/game/runs/${runId}`)).json;
      const op = (await pl.req("POST", `/api/game/runs/${runId}/events`, {
        body: { case_id: view.case_id, expected_seq: view.last_seq, request_id: `${reqTag}-op`, actions: [{ type: "case_open" }] },
      })).json;
      const bd = (await pl.req("POST", `/api/game/runs/${runId}/events`, {
        body: { case_id: view.case_id, expected_seq: op.last_seq, request_id: `${reqTag}-bd`, actions: [{ type: "breakdown_open" }] },
      })).json;
      const commit = pickCorrectTokens(s.ctx, s.ctx.content.cases.get(view.case_id)!, view.options);
      const rp = await pl.req("POST", `/api/game/runs/${runId}/responses`, {
        body: { case_id: view.case_id, expected_seq: bd.last_seq, request_id: `${reqTag}-rp`, commit },
      });
      expect(rp.status).toBe(200);
      return rp.json;
    };

    const s1 = await submitL5Story(srv, player, l5Start.run_id, "s1");
    expect(s1.completed).toBe(false);
    expect(s1.corrections).toBeUndefined();
    expect(s1.stars).toBeUndefined();

    // Close and reopen SQLite mid-final -> player resumes cleanly at story 2!
    const gameCode = pSess.json.game_code as string;
    await srv.close();
    const srv2 = await startServer({ invites: ["STUDY-ONLY"], dbPath });
    const player2 = new Client(srv2.baseUrl);
    const reAuth = await player2.req("POST", "/api/game/sessions", { body: { mode: "coded", game_code: gameCode } });
    expect(reAuth.status).toBe(200);

    const s2 = await submitL5Story(srv2, player2, l5Start.run_id, "s2");
    expect(s2.completed).toBe(false);
    expect(s2.corrections).toBeUndefined();
    expect(s2.stars).toBeUndefined();

    const s3 = await submitL5Story(srv2, player2, l5Start.run_id, "s3");
    expect(s3.completed).toBe(true);
    expect(s3.corrections).toHaveLength(3);
    expect(s3.stars).toEqual({ right_call: true, on_your_own: true, looked_first: true });

    // Export zip contains zero game records (only the 1 study session)
    const expZip = await new Client(srv2.baseUrl).req("GET", "/api/export.zip", { headers: { authorization: `Bearer ${ADMIN_TOKEN}` } });
    const expFiles = unzipFiles(expZip.buf);
    const enrLines = expFiles["enrollment.csv"]!.trim().split("\n");
    expect(enrLines).toHaveLength(2); // header + 1 study session
  });

  it("N1 + N2: withholds group rows on fixed test cases until breakdown_open; refuses re-filing accepted response after reload and returns next step", async () => {
    const dir = makeTempDir();
    const dbPath = join(dir, "n1n2.sqlite");
    const srv = await startServer({ invites: ["N1N2-1"], seed: 19, dbPath });
    const c = new Client(srv.baseUrl);
    const enr = await c.req("POST", "/api/sessions", {
      body: { participant_code: "N1N2-1", consent_version: "pilot-consent-v1", consent_accepted: true },
    });
    expect(enr.status).toBe(200);
    const sessionId = enr.json.session_id as string;

    const firstNext = (await c.req("GET", `/api/sessions/${sessionId}/next`)).json;
    expect(firstNext.phase).toBe("pre");
    const testCaseId = firstNext.case_id as string;
    const kase = srv.ctx.content.cases.get(testCaseId)!;
    expect(kase.kind).toBe("test");
    const groupIds = kase.levels.map((l) => l.id);
    const expectedSum = (prog: "A" | "B") => {
      let passes = 0;
      let size = 0;
      for (const cell of Object.values(kase.kind === "build" ? kase.start[prog] : kase.table[prog])) {
        passes += cell.passes;
        size += cell.size;
      }
      return { passes, size };
    };

    // N1: case_open receipt MUST withhold group rows
    const op = await c.req("POST", "/api/events", {
      body: { phase: "pre", case_id: testCaseId, expected_seq: 0, request_id: "n1-open", actions: [{ type: "case_open" }] },
    });
    expect(op.status).toBe(200);
    expect(op.json.breakdown_opened).toBe(false);
    expect(Object.keys(op.json.state.cells.A)).toEqual(["overall"]);
    expect(Object.keys(op.json.state.cells.B)).toEqual(["overall"]);

    // N1: GET /api/cases/:id BEFORE breakdown_open MUST withhold group rows (overall totals only)
    const beforeView = await c.req("GET", `/api/cases/${testCaseId}`);
    expect(beforeView.status).toBe(200);
    expect(beforeView.json.breakdown_opened).toBe(false);
    expect(Object.keys(beforeView.json.public.table.A)).toEqual(["overall"]);
    expect(Object.keys(beforeView.json.public.table.B)).toEqual(["overall"]);
    expect(Object.keys(beforeView.json.state.cells.A)).toEqual(["overall"]);
    expect(Object.keys(beforeView.json.state.cells.B)).toEqual(["overall"]);
    expect(beforeView.json.public.table.A.overall).toEqual(expectedSum("A"));
    expect(beforeView.json.public.table.B.overall).toEqual(expectedSum("B"));
    for (const gid of groupIds) {
      expect(beforeView.json.public.table.A[gid]).toBeUndefined();
      expect(beforeView.json.state.cells.A[gid]).toBeUndefined();
    }

    // N1: breakdown_open reveals full group rows in event receipt AND subsequent GET /api/cases/:id
    const bd = await c.req("POST", "/api/events", {
      body: { phase: "pre", case_id: testCaseId, expected_seq: op.json.last_seq, request_id: "n1-bd", actions: [{ type: "breakdown_open" }] },
    });
    expect(bd.status).toBe(200);
    expect(bd.json.breakdown_opened).toBe(true);
    for (const gid of groupIds) {
      expect(bd.json.state.cells.A[gid]).toBeDefined();
      expect(bd.json.state.cells.B[gid]).toBeDefined();
    }

    const afterView = await c.req("GET", `/api/cases/${testCaseId}`);
    expect(afterView.status).toBe(200);
    expect(afterView.json.breakdown_opened).toBe(true);
    for (const gid of groupIds) {
      expect(afterView.json.public.table.A[gid]).toBeDefined();
      expect(afterView.json.state.cells.A[gid]).toBeDefined();
    }

    // Submit valid response for the first test case
    const commit = pickCorrectTokens(srv.ctx, kase, afterView.json.options);
    const originalBody = {
      phase: "pre",
      case_id: testCaseId,
      expected_seq: bd.json.last_seq,
      request_id: "n2-submit-1",
      commit,
    };
    const accepted = await c.req("POST", "/api/responses", { body: originalBody });
    expect(accepted.status).toBe(200);
    expect(accepted.json.accepted).toBe(true);
    const nextCaseId = accepted.json.next.case_id as string;
    const acceptedSeq = accepted.json.last_seq as number;
    expect(nextCaseId).not.toBe(testCaseId);

    // N2: Simulate reload (close & reopen SQLite)
    await srv.close();
    const srv2 = await startServer({ invites: ["N1N2-1"], seed: 99, dbPath });
    const cReload = new Client(srv2.baseUrl);
    const reSess = await cReload.req("POST", "/api/sessions", {
      body: { participant_code: "N1N2-1", consent_version: "pilot-consent-v1", consent_accepted: true },
    });
    expect(reSess.status).toBe(200);

    // Re-filing with a NEW request_id MUST be refused with 409 already_accepted + next step
    const refileResp = await cReload.req("POST", "/api/responses", {
      body: { ...originalBody, request_id: "n2-submit-after-reload" },
    });
    expect(refileResp.status).toBe(409);
    expect(refileResp.json.error).toBe("already_accepted");
    expect(refileResp.json.details.next.case_id).toBe(nextCaseId);
    expect(refileResp.json.details.last_seq).toBe(acceptedSeq);

    const refileEv = await cReload.req("POST", "/api/events", {
      body: { phase: "pre", case_id: testCaseId, expected_seq: acceptedSeq, request_id: "n2-ev-after-reload", actions: [{ type: "case_open" }] },
    });
    expect(refileEv.status).toBe(409);
    expect(refileEv.json.error).toBe("already_accepted");
    expect(refileEv.json.details.next.case_id).toBe(nextCaseId);

    // Only 1 response exists in DB (no duplicate created)
    expect((srv2.ctx.db.prepare(`SELECT COUNT(*) AS n FROM responses WHERE session_id = ?`).get(sessionId) as { n: number }).n).toBe(1);

    // Exact idempotent retry with ORIGINAL request_id still succeeds (200)
    const idempRetry = await cReload.req("POST", "/api/responses", { body: originalBody });
    expect(idempRetry.status).toBe(200);
    expect(idempRetry.json).toEqual(accepted.json);
  });
});
