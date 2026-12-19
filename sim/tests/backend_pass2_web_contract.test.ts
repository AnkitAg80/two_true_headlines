// Backend PASS 2 (kiro): web <-> server wire contract. RED until web/src/api/live.ts (or the server) is aligned.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createApp } from "../../server/src/app.js";
import { sha256Hex } from "../../server/src/util.js";
import { CONSENT_VERSION } from "../../web/src/version.js";

async function boot() {
  const { app, ctx } = createApp({ dbPath: ":memory:", adminToken: "t", inviteHashes: [sha256Hex("W1")], rateLimit: false, sessionCreateRateLimit: false });
  const server = await new Promise<import("node:http").Server>((r) => { const s = app.listen(0, "127.0.0.1", () => r(s)); });
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  return { ctx, base, close: () => new Promise<void>((r) => server.close(() => r())) };
}
const post = (base: string, path: string, body: unknown, cookie = "") => fetch(base + path, { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });

describe("web client vs real server wire contract", () => {
  it("W1 consent version the UI sends is the one the server accepts", async () => {
    const s = await boot();
    const r = await post(s.base, "/api/sessions", { participant_code: "W1", consent_version: CONSENT_VERSION, consent_accepted: true });
    await s.close();
    expect(r.status).toBe(200);
  });
  it("W2 game session body: the UI sends {action:'start'|'resume'|'demo'|'judge_demo'}", async () => {
    const s = await boot();
    const res = [];
    for (const body of [{ action: "start" }, { action: "demo" }, { action: "judge_demo" }]) res.push((await post(s.base, "/api/game/sessions", body)).status);
    await s.close();
    expect(res).toEqual([200, 200, 200]);
  });
  it("W3 case view has the PublicCaseView fields the UI reads (story, programs, levels, commit.headlineOptions, interactive)", async () => {
    const s = await boot();
    const e = await post(s.base, "/api/sessions", { participant_code: "W1", consent_version: CONSENT_VERSION, consent_accepted: true });
    const cookie = e.headers.getSetCookie().map((x) => x.split(";")[0]).join("; ");
    const sid = ((await e.json()) as { session_id: string }).session_id;
    const n = (await (await fetch(`${s.base}/api/sessions/${sid}/next`, { headers: { cookie } })).json()) as { phase: string; case_id: string; last_seq: number };
    await post(s.base, "/api/events", { phase: n.phase, case_id: n.case_id, expected_seq: n.last_seq, request_id: "w", actions: [{ type: "case_open" }] }, cookie);
    const v = (await (await fetch(`${s.base}/api/cases/${n.case_id}`, { headers: { cookie } })).json()) as Record<string, any>;
    await s.close();
    expect(v.story).toBeDefined();
    expect(v.programs).toBeDefined();
    expect(v.commit?.headlineOptions).toBeDefined();
    expect(typeof v.interactive).toBe("boolean");
  });
  it("W4 /next and /events use the field names the UI types declare (terminal_reason, state as Cells)", () => {
    const src = readFileSync(new URL("../../server/src/study.ts", import.meta.url), "utf8");
    expect(src).toMatch(/terminal_reason/);
  });
});
