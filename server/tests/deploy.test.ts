import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { seededRandom, sha256Hex } from "../src/util.js";

const WEB_DIST = fileURLToPath(new URL("../../web/dist", import.meta.url));
const START_TIME = Date.parse("2026-12-20T12:00:00.000Z");

const cleanup: Array<() => Promise<void>> = [];

afterEach(async () => {
  while (cleanup.length > 0) {
    await cleanup.pop()!();
  }
});

async function listen(app: ReturnType<typeof createApp>["app"], closeDb: () => void): Promise<string> {
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  cleanup.push(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    closeDb();
  });
  const addr = server.address() as AddressInfo;
  return `http://127.0.0.1:${addr.port}`;
}

describe("Deploy readiness (live web/dist + STUDY_OPEN + env config)", () => {
  it("production web/dist (VITE_API=live) ships no answerKey/solutions/mock strings and is served same-origin by Express", async () => {
    expect(existsSync(join(WEB_DIST, "index.html"))).toBe(true);
    const assetsDir = join(WEB_DIST, "assets");
    expect(existsSync(assetsDir)).toBe(true);

    const files = readdirSync(assetsDir);
    expect(files.some((f) => f.endsWith(".js"))).toBe(true);

    for (const file of ["index.html", ...files.map((f) => `assets/${f}`)]) {
      const text = readFileSync(join(WEB_DIST, file), "utf8");
      for (const forbidden of ["answerKey", "solutions", "createMockWorld", "a1-airlines", "b1-treatments"]) {
        expect(text, `${file} leaked ${forbidden}`).not.toContain(forbidden);
      }
    }

    const { app, ctx } = createApp(
      {
        dbPath: ":memory:",
        now: () => START_TIME,
        rng: seededRandom(7),
        rateLimit: false,
        sessionCreateRateLimit: false,
      },
      WEB_DIST,
    );
    const baseUrl = await listen(app, () => ctx.db.close());

    const htmlRes = await fetch(`${baseUrl}/`);
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers.get("content-type")).toContain("text/html");
    const html = await htmlRes.text();
    expect(html).toContain("<div id=\"root\">");

    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    const healthJson = await healthRes.json();
    expect(healthJson.ok).toBe(true);
    expect(healthJson.study_open).toBe(false);
  });

  it("STUDY_OPEN=false enforces allowlist; STUDY_OPEN=true issues random anonymous codes, stores hash only, allows resume, preserves allowlist", async () => {
    const invite = "INVITE-ONLY-1";
    const closed = createApp({
      dbPath: ":memory:",
      studyOpen: false,
      inviteHashes: [sha256Hex(invite)],
      now: () => START_TIME,
      rng: seededRandom(11),
      rateLimit: false,
      sessionCreateRateLimit: false,
    });
    const closedUrl = await listen(closed.app, () => closed.ctx.db.close());

    // Closed: omitted/empty rejected, unknown rejected, allowlisted accepted
    const closedAnon = await fetch(`${closedUrl}/api/sessions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ consent_version: "v0.4", consent_accepted: true }),
    });
    expect(closedAnon.status).toBe(400);

    const closedUnknown = await fetch(`${closedUrl}/api/sessions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ participant_code: "NOPE", consent_version: "v0.4", consent_accepted: true }),
    });
    expect(closedUnknown.status).toBe(401);

    const closedOk = await fetch(`${closedUrl}/api/sessions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ participant_code: invite, consent_version: "v0.4", consent_accepted: true }),
    });
    expect(closedOk.status).toBe(200);
    const closedJson = await closedOk.json();
    expect(closedJson.participant_code).toBeUndefined();

    // Open: anonymous visitors receive distinct random codes, hash-only in DB, resumable
    const open = createApp({
      dbPath: ":memory:",
      studyOpen: true,
      inviteHashes: [sha256Hex(invite)],
      now: () => START_TIME,
      rng: seededRandom(22),
      rateLimit: false,
      sessionCreateRateLimit: false,
    });
    const openUrl = await listen(open.app, () => open.ctx.db.close());
    // F-01: GET /api/health advertises study_open: true
    expect((await (await fetch(`${openUrl}/api/health`)).json()).study_open).toBe(true);

    // Declined consent still refused with 0 rows
    const declined = await fetch(`${openUrl}/api/sessions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ consent_version: "v0.4", consent_accepted: false }),
    });
    expect(declined.status).toBe(403);
    expect((open.ctx.db.prepare(`SELECT COUNT(*) AS n FROM sessions`).get() as { n: number }).n).toBe(0);

    const v1 = await (
      await fetch(`${openUrl}/api/sessions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ consent_version: "v0.4", consent_accepted: true }),
      })
    ).json();
    const v2 = await (
      await fetch(`${openUrl}/api/sessions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ participant_code: "", consent_version: "v0.4", consent_accepted: true }),
      })
    ).json();
    expect(v1.participant_code).toMatch(/^anon-[A-Za-z0-9_-]{18,}$/);
    expect(v2.participant_code).toMatch(/^anon-[A-Za-z0-9_-]{18,}$/);
    expect(v1.participant_code).not.toBe(v2.participant_code);
    expect(v1.session_id).not.toBe(v2.session_id);

    // Only SHA-256 hash stored in SQLite (never raw code)
    const row = open.ctx.db
      .prepare(`SELECT participant_code_hash FROM sessions WHERE id = ?`)
      .get(v1.session_id) as { participant_code_hash: string };
    expect(row.participant_code_hash).toBe(sha256Hex(v1.participant_code));
    expect(row.participant_code_hash).not.toContain(v1.participant_code);

    // Resume using the issued code returns exact same session/assignment
    const resumed = await (
      await fetch(`${openUrl}/api/sessions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          participant_code: v1.participant_code,
          consent_version: "v0.4",
          consent_accepted: true,
        }),
      })
    ).json();
    expect(resumed.session_id).toBe(v1.session_id);
    expect(resumed.condition).toBe(v1.condition);
    expect(resumed.form_order).toBe(v1.form_order);

    // Unknown non-empty typo code rejected (401)
    const typo = await fetch(`${openUrl}/api/sessions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ participant_code: "anon-wrong-typo", consent_version: "v0.4", consent_accepted: true }),
    });
    expect(typo.status).toBe(401);

    // Allowlisted invite code still works when STUDY_OPEN=true
    const invRes = await fetch(`${openUrl}/api/sessions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ participant_code: invite, consent_version: "v0.4", consent_accepted: true }),
    });
    expect(invRes.status).toBe(200);
    expect((await invRes.json()).participant_code).toBeUndefined();
  });

  it("reads DB_PATH (creating parent dirs), ADMIN_TOKEN, and STUDY_OPEN from environment", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tth-env-test-"));
    cleanup.push(async () => {
      rmSync(dir, { recursive: true, force: true });
    });
    const dbFile = join(dir, "nested", "data", "tth.sqlite");
    const prev = {
      DB_PATH: process.env.DB_PATH,
      ADMIN_TOKEN: process.env.ADMIN_TOKEN,
      STUDY_OPEN: process.env.STUDY_OPEN,
    };
    process.env.DB_PATH = dbFile;
    process.env.ADMIN_TOKEN = "env-secret-admin-123";
    process.env.STUDY_OPEN = "true";
    try {
      const { app, ctx } = createApp({ now: () => START_TIME, rateLimit: false, sessionCreateRateLimit: false });
      const baseUrl = await listen(app, () => ctx.db.close());
      expect(existsSync(dbFile)).toBe(true);
      expect(ctx.config.studyOpen).toBe(true);
      expect(ctx.config.adminToken).toBe("env-secret-admin-123");

      const exp = await fetch(`${baseUrl}/api/export.zip`, {
        headers: { authorization: "Bearer env-secret-admin-123" },
      });
      expect(exp.status).toBe(200);
    } finally {
      if (prev.DB_PATH === undefined) delete process.env.DB_PATH;
      else process.env.DB_PATH = prev.DB_PATH;
      if (prev.ADMIN_TOKEN === undefined) delete process.env.ADMIN_TOKEN;
      else process.env.ADMIN_TOKEN = prev.ADMIN_TOKEN;
      if (prev.STUDY_OPEN === undefined) delete process.env.STUDY_OPEN;
      else process.env.STUDY_OPEN = prev.STUDY_OPEN;
    }
  });
});
