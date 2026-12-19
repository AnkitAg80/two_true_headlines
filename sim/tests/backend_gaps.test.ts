// Backend gap closure (kiro): B3 restart persistence, B5 independent CSV replay, B8/B8b 48 h gate and close states,
// B9a snapshot consistency and secrets. Black-box HTTP, own scorer, own SQL reads. Does not edit server/.
// Run: npx vitest run sim/tests/backend_gaps --pool=threads
import { afterAll, describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";
import type { Server } from "node:http";
import { createApp } from "../../server/src/app.js";
import { sha256Hex } from "../../server/src/util.js";

const HOUR = 3_600_000;
const T0 = Date.parse("2026-12-20T12:00:00Z");
const ADMIN = "gaps-admin-token-9f8e7d6c";
const ROOT = join(__dirname, "../..");

// ---------- independent reference data ----------
type Key = { comparison: string; numbers: string[]; headline: number; limitation: number };
const CASES = new Map<string, { kind: string; answerKey: Key }>();
for (const f of readdirSync(join(ROOT, "content/cases"))) {
  const j = JSON.parse(readFileSync(join(ROOT, "content/cases", f), "utf8"));
  CASES.set(j.id, j);
}
const MANIFEST = JSON.parse(readFileSync(join(ROOT, "content/manifest.json"), "utf8"));
const CONSENT: string = MANIFEST.consent_version ?? "v0.4";
const STUDY_CLOSE = Date.parse(MANIFEST.study_close_at);

// ---------- http helpers ----------
type R = { status: number; json: any; text: string; buf: Buffer };
class C {
  cookie = "";
  constructor(readonly base: string) {}
  async go(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<R> {
    const h: Record<string, string> = { ...headers };
    if (this.cookie && !h.cookie) h.cookie = this.cookie;
    if (body !== undefined) h["content-type"] = "application/json";
    const res = await fetch(this.base + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = res.headers.getSetCookie();
    if (sc.length) {
      const jar = new Map(this.cookie.split("; ").filter(Boolean).map((p) => [p.split("=")[0]!, p.slice(p.indexOf("=") + 1)] as [string, string]));
      for (const s of sc) {
        const first = s.split(";")[0]!;
        const k = first.slice(0, first.indexOf("="));
        const v = first.slice(first.indexOf("=") + 1);
        if (!v || /max-age=0/i.test(s)) jar.delete(k); else jar.set(k, v);
      }
      this.cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const text = buf.toString("utf8");
    let json: any = null;
    try { json = JSON.parse(text); } catch { /* binary or empty */ }
    return { status: res.status, json, text, buf };
  }
}

function unzip(buf: Buffer): Record<string, string> {
  // read via the central directory so stored and deflated entries both work
  const out: Record<string, string> = {};
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  expect(eocd).toBeGreaterThanOrEqual(0);
  const n = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < n; i += 1) {
    expect(buf.readUInt32LE(p)).toBe(0x02014b50);
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32);
    const lho = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nl).toString("utf8");
    const lnl = buf.readUInt16LE(lho + 26), lel = buf.readUInt16LE(lho + 28);
    const data = buf.subarray(lho + 30 + lnl + lel, lho + 30 + lnl + lel + csize);
    out[name] = (method === 0 ? data : inflateRawSync(data)).toString("utf8");
    p += 46 + nl + el + cl;
  }
  return out;
}

function parseCsv(text: string): { header: string[]; rows: Record<string, string>[] } {
  const rows: string[][] = [];
  let row: string[] = [], cur = "", q = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i += 1; } else q = false; } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cur); cur = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cur); cur = ""; if (row.length > 1 || row[0] !== "") rows.push(row); row = [];
    } else cur += ch;
  }
  if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
  const header = rows.shift()!;
  return { header, rows: rows.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""]))) };
}

// ---------- server harness (file DB so it can be restarted) ----------
type Srv = { base: string; ctx: ReturnType<typeof createApp>["ctx"]; clock: { t: number }; stop: () => Promise<void>; client: () => C };
const toClean: (() => void)[] = [];
afterAll(() => { for (const f of toClean) { try { f(); } catch { /* temp dir still locked by sqlite on Windows */ } } });

async function boot(codes: string[], opts: { dbPath?: string; clock?: { t: number }; seed?: number } = {}): Promise<Srv> {
  const clock = opts.clock ?? { t: T0 };
  let seed = opts.seed ?? 11;
  const rng = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const { app, ctx } = createApp({
    dbPath: opts.dbPath ?? ":memory:", adminToken: ADMIN, inviteHashes: codes.map(sha256Hex), now: () => clock.t, rng,
    rateLimit: false, sessionCreateRateLimit: false,
  });
  const server: Server = await new Promise((r) => { const s = app.listen(0, "127.0.0.1", () => r(s)); });
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  let stopped = false;
  const stop = async () => {
    if (stopped) return; stopped = true;
    await new Promise<void>((r) => server.close(() => r()));
    ctx.db.close();
  };
  return { base, ctx, clock, stop, client: () => new C(base) };
}

let rid = 0;
const rq = () => `gap-${++rid}`;
const sql = (s: Srv, q: string, ...a: any[]) => s.ctx.db.prepare(q).all(...a) as any[];

function viewOf(j: any) {
  return { kind: j.kind, levels: j.levels.map((l: any) => l.id) as string[], headline: j.commit.headlineOptions as { token: string }[], evidence: j.commit.evidenceOptions as { token: string }[], interactive: j.interactive as boolean };
}

async function enroll(c: C, code: string) {
  const r = await c.go("POST", "/api/sessions", { participant_code: code, consent_version: CONSENT, consent_accepted: true });
  expect(r.status, r.text).toBe(200);
  return r.json as { session_id: string; condition: string; form_order: string };
}
const nextOf = async (c: C, sid: string) => (await c.go("GET", `/api/sessions/${sid}/next`)).json;

const FILED: { sid: string; phase: string; case_id: string; h: number; l: number }[] = [];

/** Plays every currently active step. Returns the final /next. Random but seeded choices. */
async function play(s: Srv, c: C, sid: string, rnd: () => number, until?: (n: any) => boolean, tick = true) {
  for (;;) {
    const n = await nextOf(c, sid);
    if (n.status !== "active" || (until && until(n))) return n;
    let seq = n.last_seq as number;
    const base = { phase: n.phase, case_id: n.case_id };
    const open = await c.go("POST", "/api/events", { ...base, expected_seq: seq, request_id: rq(), actions: [{ type: "case_open" }] });
    expect(open.status, open.text).toBe(200);
    seq = open.json.last_seq;
    const v = viewOf((await c.go("GET", `/api/cases/${n.case_id}`)).json);
    if (tick) s.clock.t += 2000 + Math.floor(rnd() * 5000);
    const ev = async (actions: any[]) => {
      const r = await c.go("POST", "/api/events", { ...base, expected_seq: seq, request_id: rq(), actions });
      expect(r.status, r.text).toBe(200);
      seq = r.json.last_seq;
      if (tick) s.clock.t += 1000 + Math.floor(rnd() * 4000);
      return r.json;
    };
    if (v.kind === "build" && v.interactive) {
      const [l0, l1] = v.levels as [string, string];
      await ev([{ type: "move", program: "A", passFrom: l0, passTo: l0 }]); // rejected
      await ev([{ type: "move", program: "A", passFrom: l1, passTo: l0 }]);
      await ev([{ type: "reset" }]);
      await ev([{ type: "move", program: "A", passFrom: l1, passTo: l0 }]);
      await ev([{ type: "move", program: "B", passFrom: l1, passTo: l0 }]);
    } else if (v.kind !== "build" && rnd() < 0.5) {
      await ev([{ type: "breakdown_open" }]);
    }
    const rows = [...v.levels, "overall"];
    const row = rows[Math.floor(rnd() * rows.length)]!;
    const commit = {
      comparison: rnd() < 0.5 ? "overall" : "by_level",
      numbers: [`A.${row}`, `B.${row}`],
      headline: v.headline[Math.floor(rnd() * 4)]!.token,
      limitation: v.evidence[Math.floor(rnd() * 4)]!.token,
    };
    const fr = await c.go("POST", "/api/responses", { ...base, expected_seq: seq, request_id: rq(), commit });
    expect(fr.status, fr.text).toBe(200);
    expect(fr.json.outcome, fr.text).toBe("accepted");
    const canon = (field: string, token: string) => sql(s, `SELECT canonical_index AS i FROM options WHERE session_id = ? AND case_id = ? AND field = ? AND token = ?`, sid, n.case_id, field, token)[0].i as number;
    FILED.push({ sid, phase: n.phase, case_id: n.case_id, h: canon("headline", commit.headline), l: canon("limitation", commit.limitation) });
    if (tick) s.clock.t += 1000;
  }
}

// =====================================================================================
describe("B3 restart persistence", () => {
  it("stop, start a new instance on the same DB file, resume by code: same session, state, option order, receipts", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tth-gaps-"));
    toClean.push(() => rmSync(dir, { recursive: true, force: true }));
    const dbPath = join(dir, "study.sqlite");
    const clock = { t: T0 };
    const s1 = await boot(["P1", "P2"], { dbPath, clock, seed: 1 });
    const c1 = s1.client();
    const e1 = await enroll(c1, "P1");
    const rnd = (() => { let x = 5; return () => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return x / 4294967296; }; })();
    // finish pre test item 1, then open item 2 and move on to the main case later
    await play(s1, c1, e1.session_id, rnd, (n) => n.phase !== "pre" || n.case_id !== (sql(s1, `SELECT case_id FROM events LIMIT 1`)[0]?.case_id ?? "") && sql(s1, `SELECT COUNT(*) AS n FROM responses`)[0].n >= 1);
    const nA = await nextOf(c1, e1.session_id);
    const open = await c1.go("POST", "/api/events", { phase: nA.phase, case_id: nA.case_id, expected_seq: nA.last_seq, request_id: "restart-open", actions: [{ type: "case_open" }] });
    expect(open.status).toBe(200);
    const viewBefore = (await c1.go("GET", `/api/cases/${nA.case_id}`)).json;
    const nBefore = await nextOf(c1, e1.session_id);
    const sessionRowBefore = sql(s1, `SELECT * FROM sessions`)[0];
    const optionsBefore = sql(s1, `SELECT * FROM options ORDER BY session_id, case_id, field, display_position`);
    const respBefore = sql(s1, `SELECT * FROM responses`);
    const firstOpenBefore = sql(s1, `SELECT MIN(ts) AS t FROM events WHERE case_id = ? AND type='case_open'`, nA.case_id)[0].t;
    await s1.stop();

    const s2 = await boot(["P1", "P2"], { dbPath, clock, seed: 987654 }); // different rng: nothing may be re-randomised
    const c2 = s2.client(); // a fresh browser: no cookie
    const e2 = await enroll(c2, "P1");
    expect(e2).toEqual(e1);
    expect(await nextOf(c2, e2.session_id)).toEqual(nBefore);
    const viewAfter = (await c2.go("GET", `/api/cases/${nA.case_id}`)).json;
    expect(viewAfter).toEqual(viewBefore); // state, option tokens and their order, deadline
    expect(sql(s2, `SELECT * FROM options ORDER BY session_id, case_id, field, display_position`)).toEqual(optionsBefore);
    expect(sql(s2, `SELECT * FROM responses`)).toEqual(respBefore);
    expect(sql(s2, `SELECT * FROM sessions`)[0]).toEqual(sessionRowBefore);
    // a retried request from before the restart gets the same receipt, no new event
    const evCount = sql(s2, `SELECT COUNT(*) AS n FROM events`)[0].n;
    const retry = await c2.go("POST", "/api/events", { phase: nA.phase, case_id: nA.case_id, expected_seq: nA.last_seq, request_id: "restart-open", actions: [{ type: "case_open" }] });
    expect(retry.status).toBe(200);
    expect(retry.json).toEqual(open.json);
    expect(sql(s2, `SELECT COUNT(*) AS n FROM events`)[0].n).toBe(evCount);
    // first open time is the original one
    expect(sql(s2, `SELECT MIN(ts) AS t FROM events WHERE case_id = ? AND type='case_open'`, nA.case_id)[0].t).toBe(firstOpenBefore);
    // a second participant after restart continues the block (does not restart at slot 1)
    const e3 = await enroll(s2.client(), "P2");
    expect(e3.condition + e3.form_order).not.toBe(e1.condition + e1.form_order);
    // timed main practice deadline survives a restart too
    await play(s2, c2, e2.session_id, rnd, (n) => n.phase === "practice");
    const m = await nextOf(c2, e2.session_id);
    await c2.go("POST", "/api/events", { phase: m.phase, case_id: m.case_id, expected_seq: m.last_seq, request_id: rq(), actions: [{ type: "case_open" }] });
    const deadline1 = (await nextOf(c2, e2.session_id)).main_deadline_at;
    expect(deadline1).toBeTruthy();
    await s2.stop();
    const s3 = await boot(["P1", "P2"], { dbPath, clock, seed: 3 });
    const c3 = s3.client();
    await enroll(c3, "P1");
    expect((await nextOf(c3, e2.session_id)).main_deadline_at).toBe(deadline1);
    clock.t += 10 * 60_000; // exactly at the deadline, no client request happened in between
    const late = await nextOf(c3, e2.session_id);
    expect(late.status).toBe("incomplete");
    await s3.stop();
  }, 60_000);

  it("a coded game player resumes by code after a restart with the same progress", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tth-gaps-"));
    toClean.push(() => rmSync(dir, { recursive: true, force: true }));
    const dbPath = join(dir, "game.sqlite");
    const s1 = await boot(["G"], { dbPath });
    const c = s1.client();
    const start = await c.go("POST", "/api/game/sessions", { action: "start" });
    expect(start.status, start.text).toBe(200);
    const code: string = start.json.resume_code ?? start.json.game_code;
    expect(typeof code).toBe("string");
    const run = await c.go("POST", "/api/game/runs", { puzzle_id: "L1-1", request_id: "g-run-1" });
    expect(run.status, run.text).toBe(200);
    const mapBefore = (await c.go("GET", "/api/game/map")).json;
    await s1.stop();
    const s2 = await boot(["G"], { dbPath, seed: 99 });
    const c2 = s2.client();
    expect((await c2.go("POST", "/api/game/sessions", { action: "resume", resume_code: "wrong-code" })).status).toBeGreaterThanOrEqual(400);
    const res = await c2.go("POST", "/api/game/sessions", { action: "resume", resume_code: code });
    expect(res.status, res.text).toBe(200);
    expect((await c2.go("GET", "/api/game/map")).json).toEqual(mapBefore);
    const again = await c2.go("POST", "/api/game/runs", { puzzle_id: "L1-1", request_id: "g-run-2" });
    expect(again.status).toBe(200);
    expect(again.json.run_id).toBe(run.json.run_id); // unfinished run is resumed
    expect(JSON.stringify(res.json)).not.toContain(code); // the code is not echoed on resume
    await s2.stop();
  }, 30_000);
});

// =====================================================================================
// One shared world for B5 / B8 / B9a: 8 sessions through the full protocol on a controlled clock.
describe("B5 / B8 / B9a full protocol world", () => {
  const codes = Array.from({ length: 8 }, (_, i) => `W${i}`);
  const state: { s?: Srv; sess: { sid: string; c: C; code: string; condition: string; order: string; post?: number }[]; gate: any; exportZip?: Record<string, string>; exportTime?: number } = { sess: [], gate: {} };

  it("plays 8 sessions: pre, practice, post, 48 h gate, delayed", async () => {
    const s = await boot(codes, { seed: 4242 });
    state.s = s;
    const rnd = (() => { let x = 77; return () => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return x / 4294967296; }; })();
    for (const code of codes) {
      const c = s.client();
      const e = await enroll(c, code);
      state.sess.push({ sid: e.session_id, c, code, condition: e.condition, order: e.form_order });
    }
    // all four cells occur twice
    const cells = state.sess.map((x) => x.condition + x.order);
    expect(new Set(cells.slice(0, 4)).size).toBe(4);
    expect(new Set(cells.slice(4)).size).toBe(4);
    for (const x of state.sess) {
      const n = await play(s, x.c, x.sid, rnd);
      expect(n.status).toBe("waiting");
      x.post = sql(s, `SELECT MAX(submitted_at) AS t FROM responses WHERE session_id = ? AND phase = 'post'`, x.sid)[0].t;
      expect(x.post).toBeGreaterThan(0);
      s.clock.t += 60_000;
    }
    // ---- B8: gate on session 0 (47h59m refuse, 48h opens) ----
    const g = state.sess[0]!;
    const waitingCase = "b1-treatments";
    s.clock.t = g.post! + 47 * HOUR + 59 * 60_000;
    const w = await nextOf(g.c, g.sid);
    expect(w.status).toBe("waiting");
    expect(Date.parse(w.available_at)).toBe(g.post! + 48 * HOUR);
    const delayedCases = JSON.parse(sql(s, `SELECT test_order_json FROM sessions WHERE id = ?`, g.sid)[0].test_order_json).D as string[];
    const first = delayedCases[0]!;
    const refusedGet = await g.c.go("GET", `/api/cases/${first}`);
    expect(refusedGet.status).toBeGreaterThanOrEqual(400);
    expect(refusedGet.status).toBeLessThan(500);
    const refusedOpen = await g.c.go("POST", "/api/events", { phase: "delayed", case_id: first, expected_seq: w.last_seq, request_id: rq(), actions: [{ type: "case_open" }] });
    expect(refusedOpen.status).toBeGreaterThanOrEqual(400);
    expect(refusedOpen.status).toBeLessThan(500);
    const refusedFile = await g.c.go("POST", "/api/responses", { phase: "delayed", case_id: first, expected_seq: w.last_seq, request_id: rq(), commit: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: "x", limitation: "y" } });
    expect(refusedFile.status).toBeGreaterThanOrEqual(400);
    expect(sql(s, `SELECT COUNT(*) AS n FROM events WHERE phase = 'delayed'`)[0].n).toBe(0);
    // one millisecond before the gate: still waiting
    s.clock.t = g.post! + 48 * HOUR - 1;
    expect((await nextOf(g.c, g.sid)).status).toBe("waiting");
    expect((await g.c.go("GET", `/api/cases/${first}`)).status).toBeGreaterThanOrEqual(400);
    // exactly 48 h: open
    s.clock.t = g.post! + 48 * HOUR;
    const o = await nextOf(g.c, g.sid);
    expect(o.status).toBe("active");
    expect(o.phase).toBe("delayed");
    await play(s, g.c, g.sid, rnd, undefined, false); // no ticking so the first open is exactly at 48 h
    state.gate.hours0 = 48;
    // session 1 returns at 48 h 30 min
    const g1 = state.sess[1]!;
    s.clock.t = Math.max(s.clock.t, g1.post! + 48 * HOUR + 30 * 60_000);
    await play(s, g1.c, g1.sid, rnd, undefined, false);
    state.gate.hours1 = 48.5;
    // the rest return later
    for (const x of state.sess.slice(2)) {
      s.clock.t = Math.max(s.clock.t + 1000, x.post! + 49 * HOUR);
      const n = await play(s, x.c, x.sid, rnd);
      expect(n.status).toBe("complete");
    }
    void waitingCase;
  }, 120_000);

  it("B8: the export shows hours_since_post (48 and 48.5 exactly; matches my own timestamp arithmetic for all)", async () => {
    const s = state.s!;
    const res = await s.client().go("GET", "/api/export.zip", undefined, { authorization: `Bearer ${ADMIN}` });
    expect(res.status, res.text.slice(0, 200)).toBe(200);
    state.exportZip = unzip(res.buf);
    const { rows } = parseCsv(state.exportZip["export.csv"]!);
    for (const x of state.sess) {
      const mine = sql(s, `SELECT MIN(ts) AS t FROM events WHERE session_id = ? AND phase = 'delayed' AND type = 'case_open'`, x.sid)[0].t as number;
      const expected = (mine - x.post!) / HOUR;
      const delayedRows = rows.filter((r) => r.session_id === x.sid && r.phase === "delayed");
      expect(delayedRows.length).toBe(3);
      for (const r of delayedRows) expect(Number(r.hours_since_post)).toBeCloseTo(expected, 5);
      for (const r of rows.filter((q) => q.session_id === x.sid && q.phase !== "delayed")) expect(r.hours_since_post).toBe("");
    }
    const h = (sid: string) => Number(rows.find((r) => r.session_id === sid && r.phase === "delayed")!.hours_since_post);
    expect(h(state.sess[0]!.sid)).toBe(48);
    expect(h(state.sess[1]!.sid)).toBe(48.5);
  });

  it("B5: re-score every exported row from raw commits, option tables and content keys; match the export exactly", () => {
    const s = state.s!;
    const { header, rows } = parseCsv(state.exportZip!["export.csv"]!);
    const dm = readFileSync(join(ROOT, "docs/data_model.md"), "utf8").split("\n").find((l) => l.startsWith("session_id,condition,form_order"))!.trim();
    expect(header.join(",")).toBe(dm);
    expect(rows.length).toBe(8 * 13);
    const stored = sql(s, `SELECT * FROM responses`);
    expect(stored.length).toBe(rows.length);
    const seen = new Set<string>();
    for (const row of rows) {
      const key = `${row.session_id}|${row.phase}|${row.case_id}`;
      expect(seen.has(key), "duplicate export row " + key).toBe(false);
      seen.add(key);
      const resp = stored.find((r) => r.session_id === row.session_id && r.phase === row.phase && r.case_id === row.case_id)!;
      expect(resp, key).toBeDefined();
      const commit = JSON.parse(resp.commit_json) as { comparison: string; numbers: string[]; headline: string; limitation: string };
      const kase = CASES.get(row.case_id!)!;
      // the stored commit holds canonical indices (server normalisation); my own record of the filed tokens must map to them
      const mine = FILED.find((q) => q.sid === row.session_id && q.phase === row.phase && q.case_id === row.case_id)!;
      expect(mine, key).toBeDefined();
      expect(Number(commit.headline), key).toBe(mine.h);
      expect(Number(commit.limitation), key).toBe(mine.l);
      const idxOf = (field: string, _t: string) => (field === "headline" ? mine.h : mine.l);
      const sc = {
        comparison: commit.comparison === kase.answerKey.comparison ? 1 : 0,
        numbers: new Set(commit.numbers).size === 2 && commit.numbers.every((x) => kase.answerKey.numbers.includes(x)) ? 1 : 0,
        headline: idxOf("headline", commit.headline) === kase.answerKey.headline ? 1 : 0,
        limitation: idxOf("limitation", commit.limitation) === kase.answerKey.limitation ? 1 : 0,
      };
      expect(Number(row.score_comparison), key).toBe(sc.comparison);
      expect(Number(row.score_numbers), key).toBe(sc.numbers);
      expect(Number(row.score_headline), key).toBe(sc.headline);
      expect(Number(row.score_limitation), key).toBe(sc.limitation);
      expect(Number(row.total), key).toBe(sc.comparison + sc.numbers + sc.headline + sc.limitation);
      expect(row.comparison).toBe(commit.comparison);
      expect(row.numbers).toBe(`${commit.numbers.find((x) => x.startsWith("A."))}|${commit.numbers.find((x) => x.startsWith("B."))}`);
      expect(row.headline).toBe(String(mine.h));
      expect(row.limitation).toBe(String(mine.l));
      expect(String(commit.headline)).toBe(row.headline);
      // metrics from raw events
      const ev = sql(s, `SELECT * FROM events WHERE session_id = ? AND phase = ? AND case_id = ? ORDER BY seq`, row.session_id, row.phase, row.case_id);
      const submit = ev.find((e) => e.type === "commit_submit")!;
      expect(submit.seq).toBe(resp.submit_seq);
      const firstOpen = ev.find((e) => e.type === "case_open")!;
      expect(Number(row.seconds_on_case)).toBeCloseTo((submit.ts - firstOpen.ts) / 1000, 3);
      const before = ev.filter((e) => e.seq < submit.seq);
      const isTest = row.phase !== "practice";
      expect(row.opened_breakdown).toBe(isTest ? (before.some((e) => e.type === "breakdown_open") ? "1" : "0") : "");
      const editorBuild = kase.kind === "build" && row.condition === "editor";
      expect(row.hints).toBe(String(ev.filter((e) => e.type === "hint_shown").length));
      if (editorBuild) {
        expect(row.moves).toBe(String(ev.filter((e) => e.type === "move").length));
        expect(row.rejected_moves).toBe(String(ev.filter((e) => e.type === "move_rejected").length));
        expect(row.resets).toBe(String(ev.filter((e) => e.type === "reset").length));
        const goalIdx = ev.findIndex((e) => e.goal_met === 1);
        expect(goalIdx).toBeGreaterThanOrEqual(0);
        expect(Number(row.moves_to_goal)).toBe(ev.slice(0, goalIdx + 1).filter((e) => e.type === "move").length);
        expect(Number(row.seconds_to_goal)).toBeCloseTo((ev[goalIdx].ts - firstOpen.ts) / 1000, 3);
      } else {
        for (const f of ["seconds_to_goal", "moves_to_goal", "moves", "rejected_moves", "resets"]) expect(row[f], f).toBe("");
      }
    }
    // phase structure: 3 pre, 4 practice, 3 post, 3 delayed per session
    for (const x of state.sess) {
      const mine = rows.filter((r) => r.session_id === x.sid);
      const count = (p: string) => mine.filter((r) => r.phase === p).length;
      expect([count("pre"), count("practice"), count("post"), count("delayed")]).toEqual([3, 4, 3, 3]);
    }
    // non-trivial coverage: the random choices produced several different totals
    expect(new Set(rows.map((r) => r.total)).size).toBeGreaterThanOrEqual(3);
  });

  it("B5: tampering with a stored score, a commit or an event makes the export refuse; restoring heals it", async () => {
    const s = state.s!;
    const call = () => s.client().go("GET", "/api/export.zip", undefined, { authorization: `Bearer ${ADMIN}` });
    const victim = sql(s, `SELECT * FROM responses WHERE phase = 'pre' LIMIT 1`)[0];
    const scores = victim.item_scores as string;
    const flip = (js: string) => { const o = JSON.parse(js); o.headline = 1 - o.headline; return JSON.stringify(o); };
    s.ctx.db.prepare(`UPDATE responses SET item_scores = ? WHERE session_id = ? AND phase = ? AND case_id = ?`).run(flip(scores), victim.session_id, victim.phase, victim.case_id);
    const t1 = await call();
    expect(t1.status).toBe(500);
    expect(t1.json.error).toBe("export_integrity_error");
    expect(t1.buf.length).toBeLessThan(300); // no partial zip, no stack
    s.ctx.db.prepare(`UPDATE responses SET item_scores = ? WHERE session_id = ? AND phase = ? AND case_id = ?`).run(scores, victim.session_id, victim.phase, victim.case_id);
    // tamper total only
    s.ctx.db.prepare(`UPDATE responses SET total = ? WHERE session_id = ? AND phase = ? AND case_id = ?`).run((victim.total + 1) % 5, victim.session_id, victim.phase, victim.case_id);
    expect((await call()).status).toBe(500);
    s.ctx.db.prepare(`UPDATE responses SET total = ? WHERE session_id = ? AND phase = ? AND case_id = ?`).run(victim.total, victim.session_id, victim.phase, victim.case_id);
    // tamper the commit (changes the recomputed score unless it happens to be equal; use a different comparison)
    const cm = JSON.parse(victim.commit_json);
    cm.comparison = cm.comparison === "overall" ? "by_level" : "overall";
    s.ctx.db.prepare(`UPDATE responses SET commit_json = ? WHERE session_id = ? AND phase = ? AND case_id = ?`).run(JSON.stringify(cm), victim.session_id, victim.phase, victim.case_id);
    const key = CASES.get(victim.case_id)!.answerKey;
    const changes = (cm.comparison === key.comparison ? 1 : 0) !== JSON.parse(scores).comparison;
    expect(changes).toBe(true);
    expect((await call()).status).toBe(500);
    s.ctx.db.prepare(`UPDATE responses SET commit_json = ? WHERE session_id = ? AND phase = ? AND case_id = ?`).run(victim.commit_json, victim.session_id, victim.phase, victim.case_id);
    // opened_breakdown flag
    s.ctx.db.prepare(`UPDATE responses SET opened_breakdown = ? WHERE session_id = ? AND phase = ? AND case_id = ?`).run(1 - victim.opened_breakdown, victim.session_id, victim.phase, victim.case_id);
    expect((await call()).status).toBe(500);
    s.ctx.db.prepare(`UPDATE responses SET opened_breakdown = ? WHERE session_id = ? AND phase = ? AND case_id = ?`).run(victim.opened_breakdown, victim.session_id, victim.phase, victim.case_id);
    // orphan response
    s.ctx.db.exec("PRAGMA foreign_keys = OFF");
    s.ctx.db.prepare(`INSERT INTO responses (session_id, phase, case_id, submit_seq, commit_json, item_scores, total, opened_breakdown, submitted_at) VALUES ('ghost','pre','a1-airlines',1,'{}','{}',0,0,1)`).run();
    expect((await call()).status).toBe(500);
    s.ctx.db.prepare(`DELETE FROM responses WHERE session_id = 'ghost'`).run();
    s.ctx.db.exec("PRAGMA foreign_keys = ON");
    expect((await call()).status).toBe(200);
  });

  it("B9a: snapshots stay internally consistent while responses and events arrive concurrently", async () => {
    // fresh server so there is live traffic to race against
    const s = await boot(Array.from({ length: 12 }, (_, i) => `S${i}`), { seed: 5 });
    try {
      const rnd = (() => { let x = 9; return () => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return x / 4294967296; }; })();
      const players = [];
      for (let i = 0; i < 12; i += 1) { const c = s.client(); const e = await enroll(c, `S${i}`); players.push({ c, sid: e.session_id }); }
      let running = true;
      const exports: R[] = [];
      const exporter = (async () => {
        while (running) {
          exports.push(await s.client().go("GET", "/api/export.zip", undefined, { authorization: `Bearer ${ADMIN}` }));
          await new Promise((r) => setTimeout(r, 5));
        }
      })();
      await Promise.all(players.map((p) => play(s, p.c, p.sid, rnd, undefined, false)));
      running = false;
      await exporter;
      expect(exports.length).toBeGreaterThanOrEqual(3);
      const sizes = new Set<number>();
      for (const e of exports) {
        expect(e.status, e.text.slice(0, 200)).toBe(200);
        const files = unzip(e.buf);
        expect(Object.keys(files).sort()).toEqual(["enrollment.csv", "export.csv"]);
        const enr = parseCsv(files["enrollment.csv"]!).rows;
        const exp = parseCsv(files["export.csv"]!).rows;
        sizes.add(exp.length);
        expect(new Set(enr.map((r) => r.snapshot_at)).size).toBeLessThanOrEqual(1); // one snapshot time
        for (const r of enr) expect(exp.filter((x) => x.session_id === r.session_id).length, `accepted_count for ${r.session_id}`).toBe(Number(r.accepted_count));
        for (const r of exp) expect(enr.some((x) => x.session_id === r.session_id)).toBe(true);
      }
      expect(sizes.size).toBeGreaterThanOrEqual(2); // exports really interleaved with writes
      // the last export, taken after all writes, has everything
      const last = parseCsv(unzip((await s.client().go("GET", "/api/export.zip", undefined, { authorization: `Bearer ${ADMIN}` })).buf)["export.csv"]!).rows;
      expect(last.length).toBe(12 * 10);
    } finally { await s.stop(); }
  }, 120_000);

  it("B9a: no secrets, no game records and no free text in either file; unauthorised requests get nothing", async () => {
    const s = state.s!;
    // add game activity that must never reach the study export
    const gc = s.client();
    const gs = await gc.go("POST", "/api/game/sessions", { action: "start" });
    const gcode: string = gs.json.resume_code ?? gs.json.game_code;
    await gc.go("POST", "/api/game/runs", { puzzle_id: "L1-1", request_id: "g-secret-run" });
    const dc = s.client();
    await dc.go("POST", "/api/game/sessions", { action: "judge_demo" });
    const jr = await dc.go("POST", "/api/game/runs", { puzzle_id: "L2-1", request_id: "g-judge", mode: "judge_demo" });
    expect(jr.status, jr.text).toBe(200);
    const files = unzip((await s.client().go("GET", "/api/export.zip", undefined, { authorization: `Bearer ${ADMIN}` })).buf);
    const all = files["export.csv"] + "\n" + files["enrollment.csv"];
    const secrets = [...codes, ...codes.map(sha256Hex), ADMIN, sha256Hex(ADMIN), gcode, sha256Hex(gcode), "tth_session", "tth_game", "tth_demo", "Bearer", "g-secret-run", "g-judge", "gap-"];
    for (const x of secrets) expect(all, x).not.toContain(x);
    for (const pid of sql(s, `SELECT player_id FROM game_players`)) expect(all).not.toContain(pid.player_id);
    // no game-only cases or run ids
    for (const id of ["l1-2-buses", "l1-3-shelters", "l2-2-clinics", "l3-1-schools", "l4-3-districts", "l5-1-batteries", "run_"]) expect(all).not.toContain(id);
    // only study cases appear
    const studyCases = new Set<string>([...MANIFEST.forms.A, ...MANIFEST.forms.B, ...MANIFEST.forms.D, "main-coaching", "t1-hospitals", "t2-freethrows", "t3-tutoring"]);
    for (const r of parseCsv(files["export.csv"]!).rows) expect(studyCases.has(r.case_id!), r.case_id).toBe(true);
    // session ids in the export are opaque ids, not the invite code or its hash
    for (const r of parseCsv(files["enrollment.csv"]!).rows) { expect(r.session_id).toMatch(/^[0-9a-f]{20,}$/); expect(codes.includes(r.session_id!)).toBe(false); }
    // enrollment status for the world after delayed
    const enr = parseCsv(files["enrollment.csv"]!).rows;
    expect(enr.length).toBe(8);
    expect(enr.every((r) => r.status === "complete")).toBe(true);
    expect(enr.every((r) => Number(r.accepted_count) === 13)).toBe(true);
    // unauthorised
    for (const hdr of [{}, { authorization: "Bearer nope" }, { authorization: ADMIN }, { authorization: `Basic ${ADMIN}` }] as Record<string, string>[]) {
      const r = await s.client().go("GET", "/api/export.zip", undefined, hdr);
      expect(r.status).toBe(401);
      expect(r.text).not.toMatch(/session_id/);
    }
    expect((await s.client().go("GET", `/api/export.zip?admin_token=${ADMIN}`)).status).toBe(401);
    expect((await state.sess[0]!.c.go("GET", "/api/export.zip")).status).toBe(401);
  });
});

// =====================================================================================
describe("B8b terminal states at expiry and study close, with no client request in between", () => {
  it("main_timeout, core_incomplete, never-opened enrollment, delayed_missing; post outcomes preserved", async () => {
    const codes = ["X", "Y", "Z", "W", "V"];
    const s = await boot(codes, { seed: 31 });
    try {
      const rnd = (() => { let x = 3; return () => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return x / 4294967296; }; })();
      const mk = async (code: string) => { const c = s.client(); const e = await enroll(c, code); return { c, sid: e.session_id, condition: e.condition }; };
      const X = await mk("X"), Y = await mk("Y"), Z = await mk("Z"), W = await mk("W"), V = await mk("V");
      // X: core complete, never returns for delayed
      expect((await play(s, X.c, X.sid, rnd)).status).toBe("waiting");
      // Y: pre only (3 items), then walks away
      await play(s, Y.c, Y.sid, rnd, (n) => n.phase !== "pre");
      // W: gets to the main case, opens it, disconnects
      await play(s, W.c, W.sid, rnd, (n) => n.phase === "practice");
      const wn = await nextOf(W.c, W.sid);
      const wo = await W.c.go("POST", "/api/events", { phase: wn.phase, case_id: wn.case_id, expected_seq: wn.last_seq, request_id: rq(), actions: [{ type: "case_open" }] });
      expect(wo.status).toBe(200);
      const openedAt = s.clock.t;
      // V: same, but another participant never opened anything (Z is that one); V finishes core only after the others
      // Z: never opens anything.
      s.clock.t = openedAt + 10 * 60_000 + 1; // main expired; study still open
      const adm = () => s.client().go("GET", "/api/export.zip", undefined, { authorization: `Bearer ${ADMIN}` });
      let enr = parseCsv(unzip((await adm()).buf)["enrollment.csv"]!).rows;
      const by = (sid: string) => enr.find((r) => r.session_id === sid)!;
      expect(by(W.sid).status).toBe("incomplete");
      expect(by(W.sid).incomplete_reason).toBe("main_timeout");
      expect(Date.parse(by(W.sid).incomplete_at!)).toBe(openedAt + 10 * 60_000);
      expect(by(Z.sid).status).toBe("active");
      expect(by(Z.sid).accepted_count).toBe("0");
      expect(by(Y.sid).status).toBe("active");
      expect(by(X.sid).status).toBe("waiting");
      let exp = parseCsv(unzip((await adm()).buf)["export.csv"]!).rows;
      expect(exp.filter((r) => r.session_id === W.sid && r.phase === "practice").length).toBe(0);
      expect(exp.filter((r) => r.session_id === W.sid).length).toBe(3); // pre kept
      // no solution or new response for W afterwards
      expect((await W.c.go("GET", `/api/cases/${wn.case_id}`)).status).toBeGreaterThanOrEqual(400);
      const lateFile = await W.c.go("POST", "/api/responses", { phase: "practice", case_id: wn.case_id, expected_seq: wo.json.last_seq, request_id: rq(), commit: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: "a", limitation: "b" } });
      expect(lateFile.status).toBeGreaterThanOrEqual(400);
      expect(JSON.stringify(lateFile.json)).not.toMatch(/correction|stars|headlines/);
      // study close
      s.clock.t = STUDY_CLOSE + 1;
      enr = parseCsv(unzip((await adm()).buf)["enrollment.csv"]!).rows;
      expect(enr.length).toBe(5); // one enrollment row each, including the never-opened one
      expect(by(X.sid).status).toBe("delayed_missing");
      expect(by(Y.sid).status).toBe("incomplete");
      expect(by(Y.sid).incomplete_reason).toBe("core_incomplete");
      expect(by(Z.sid).status).toBe("incomplete");
      expect(by(Z.sid).incomplete_reason).toBe("core_incomplete");
      expect(by(W.sid).incomplete_reason).toBe("main_timeout"); // first terminal reason sticks
      expect(by(V.sid).status).toBe("incomplete");
      exp = parseCsv(unzip((await adm()).buf)["export.csv"]!).rows;
      expect(exp.filter((r) => r.session_id === Z.sid).length).toBe(0); // zero response rows
      expect(exp.filter((r) => r.session_id === X.sid).map((r) => r.phase).sort()).toEqual(["post", "post", "post", "practice", "practice", "practice", "practice", "pre", "pre", "pre"]);
      expect(exp.filter((r) => r.session_id === Y.sid).length).toBe(3);
      expect(exp.some((r) => r.phase === "delayed")).toBe(false);
      // after close, nothing new can be written and /next says so
      const xn = await nextOf(X.c, X.sid);
      expect(xn.status).toBe("delayed_missing");
      const delayedFirst = JSON.parse(sql(s, `SELECT test_order_json FROM sessions WHERE id = ?`, X.sid)[0].test_order_json).D[0];
      const post = await X.c.go("POST", "/api/events", { phase: "delayed", case_id: delayedFirst, expected_seq: xn.last_seq, request_id: rq(), actions: [{ type: "case_open" }] });
      expect(post.status).toBeGreaterThanOrEqual(400);
      expect(post.status).toBeLessThan(500);
      // Y can no longer continue the core session
      const yn = await nextOf(Y.c, Y.sid);
      expect(yn.status).toBe("incomplete");
      expect(yn.case_id ?? null).toBeNull();
    } finally { await s.stop(); }
  }, 120_000);
});
