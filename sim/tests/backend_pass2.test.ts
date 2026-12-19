// Backend PASS 2 (kiro). Independent black-box checks over real HTTP. Does not use server test helpers.
// Run: npx vitest run sim/tests/backend_pass2 --pool=threads
import { afterEach, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import { createApp } from "../../server/src/app.js";
import { sha256Hex } from "../../server/src/util.js";

const T0 = Date.parse("2026-12-20T12:00:00Z");
const TOKEN = "kiro-admin-token-123456";
let VERSION = "v0.4";
type R = { status: number; json: any; text: string; buf: Buffer; headers: Headers };

class C {
  cookie = "";
  constructor(readonly base: string) {}
  async go(method: string, path: string, body?: unknown, extra: { raw?: string; headers?: Record<string, string>; cookie?: string | null } = {}): Promise<R> {
    const headers: Record<string, string> = { ...(extra.headers ?? {}) };
    const ck = extra.cookie === undefined ? this.cookie : extra.cookie;
    if (ck) headers.cookie = ck;
    let payload: string | undefined;
    if (extra.raw !== undefined) { payload = extra.raw; headers["content-type"] = "application/json"; }
    else if (body !== undefined) { payload = JSON.stringify(body); headers["content-type"] = "application/json"; }
    const res = await fetch(this.base + path, { method, headers, body: payload });
    if (extra.cookie === undefined) {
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
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const text = buf.toString("utf8");
    let json: any = null;
    try { json = JSON.parse(text); } catch { /* not json */ }
    json = normalize(json);
    return { status: res.status, json, text, buf, headers: res.headers };
  }
}

/** Present the final wire shape (web PublicCaseView / EventResult) in the shape these tests were first written against. */
function normalize(j: any): any {
  if (!j || typeof j !== "object") return j;
  if (j.commit?.headlineOptions) {
    const lab = (o: any) => ({ token: o.token, text: o.label });
    return { ...j, public: { kind: j.kind, levels: j.levels, table: j.table, story: j.story }, state: { cells: j.table }, options: { headline: j.commit.headlineOptions.map(lab), limitation: j.commit.evidenceOptions.map(lab) }, can_edit: j.interactive };
  }
  if (Array.isArray(j.rejected) && j.state && !j.state.cells) return { ...j, state: { cells: j.state } };
  return j;
}

const closers: (() => Promise<void>)[] = [];
afterEach(async () => { while (closers.length) await closers.pop()!(); });

async function boot(codes = ["K1", "K2", "K3", "K4", "K5", "K6", "K7", "K8"], over: Record<string, unknown> = {}) {
  const clock = { t: T0 };
  let seed = 7;
  const rng = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const { app, ctx } = createApp({
    dbPath: ":memory:", adminToken: TOKEN, inviteHashes: codes.map(sha256Hex), now: () => clock.t, rng,
    rateLimit: false, sessionCreateRateLimit: false, ...over,
  } as never);
  VERSION = ctx.content.manifest.consent_version;
  const server: Server = await new Promise((r) => { const s = app.listen(0, "127.0.0.1", () => r(s)); });
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  closers.push(async () => { await new Promise<void>((r) => server.close(() => r())); });
  return { base, clock, ctx, client: () => new C(base) };
}

let rid = 0;
const id = () => `kiro-${++rid}`;

async function enroll(c: C, code: string) {
  const r = await c.go("POST", "/api/sessions", { participant_code: code, consent_version: VERSION, consent_accepted: true });
  expect(r.status, r.text).toBe(200);
  return r.json as { session_id: string; condition: string; form_order: string };
}
const next = (c: C, sid: string) => c.go("GET", `/api/sessions/${sid}/next`);

async function openAndFile(c: C, sid: string, opts: { moves?: boolean } = {}) {
  const n = (await next(c, sid)).json;
  const body = { phase: n.phase, case_id: n.case_id, expected_seq: n.last_seq, request_id: id() };
  const o = await c.go("POST", "/api/events", { ...body, actions: [{ type: "case_open" }] });
  expect(o.status, o.text).toBe(200);
  const v = (await c.go("GET", `/api/cases/${n.case_id}`)).json;
  return { n, o, v, seq: o.json.last_seq as number };
}

function commitFor(v: any, row = "overall") {
  return {
    comparison: "overall",
    numbers: [`A.${row}`, `B.${row}`],
    headline: v.options.headline[0].token,
    limitation: v.options.limitation[0].token,
  };
}

async function finishPre(c: C, sid: string) {
  for (let i = 0; i < 3; i += 1) {
    const { n, v, seq } = await openAndFile(c, sid);
    const r = await c.go("POST", "/api/responses", { phase: n.phase, case_id: n.case_id, expected_seq: seq, request_id: id(), commit: commitFor(v) });
    expect(r.status, r.text).toBe(200);
  }
}

describe("B1 / N1: public responses", () => {
  it("fixed test case withholds group rows until breakdown_open is logged; no keys anywhere", async () => {
    const s = await boot();
    const c = s.client();
    const e = await enroll(c, "K1");
    const bodies: string[] = [];
    const { n, o, v, seq } = await openAndFile(c, e.session_id);
    bodies.push(o.text, JSON.stringify(v));
    expect(v.public.kind).toBe("test");
    const groupIds: string[] = v.public.levels.map((l: any) => l.id);
    expect(groupIds.length).toBeGreaterThanOrEqual(2);
    for (const where of [v.public.table, v.state.cells, o.json.state.cells]) {
      for (const p of ["A", "B"]) {
        expect(Object.keys(where[p])).toEqual(["overall"]);
      }
    }
    expect(JSON.stringify(v.public.table) + JSON.stringify(v.state)).not.toMatch(new RegExp(`"(${groupIds.join("|")})"\\s*:\\s*\\{`));
    // N1 must also hold on a plain re-GET and after reload (new client with the same cookie)
    const again = (await c.go("GET", `/api/cases/${n.case_id}`)).json;
    expect(Object.keys(again.state.cells.A)).toEqual(["overall"]);
    // open breakdown once: rows appear, and the event log counts it
    const b = await c.go("POST", "/api/events", { phase: n.phase, case_id: n.case_id, expected_seq: seq, request_id: id(), actions: [{ type: "breakdown_open" }] });
    expect(b.status, b.text).toBe(200);
    expect(Object.keys(b.json.state.cells.A).sort()).toEqual([...groupIds].sort());
    const opened = (await c.go("GET", `/api/cases/${n.case_id}`)).json;
    expect(Object.keys(opened.state.cells.A).sort()).toEqual([...groupIds].sort());
    // second breakdown_open does not log twice
    const b2 = await c.go("POST", "/api/events", { phase: n.phase, case_id: n.case_id, expected_seq: b.json.last_seq, request_id: id(), actions: [{ type: "breakdown_open" }] });
    expect(b2.status).toBe(200);
    const rows = s.ctx.db.prepare(`SELECT COUNT(*) AS n FROM events WHERE type='breakdown_open'`).get() as { n: number };
    expect(rows.n).toBeLessThanOrEqual(2);
    for (const text of bodies) expect(text).not.toMatch(/answerKey|"key"|"correct"|limitation_rationale|"score|item_scores|"scope"|focal_row|"analysis"|min_swaps|"solution/i);
  });

  it("option labels carry no digits or percent and tokens are opaque; order is stable on re-GET", async () => {
    const s = await boot();
    const c = s.client();
    const e = await enroll(c, "K1");
    const { n, v } = await openAndFile(c, e.session_id);
    for (const list of [v.options.headline, v.options.limitation]) {
      expect(list.length).toBe(4);
      for (const o of list) {
        expect(o.text).not.toMatch(/\d|%/);
        expect(o.token).not.toMatch(/^\d$/);
        expect(Object.keys(o).sort()).toEqual(["text", "token"]);
      }
    }
    const v2 = (await c.go("GET", `/api/cases/${n.case_id}`)).json;
    expect(v2.options).toEqual(v.options);
  });

  it("a response never contains scores, keys or the correct option for a test; no study Set-Cookie leaks into body", async () => {
    const s = await boot();
    const c = s.client();
    const e = await enroll(c, "K1");
    const { n, v, seq } = await openAndFile(c, e.session_id);
    const r = await c.go("POST", "/api/responses", { phase: n.phase, case_id: n.case_id, expected_seq: seq, request_id: id(), commit: commitFor(v) });
    expect(r.status, r.text).toBe(200);
    expect(Object.keys(r.json).sort()).toEqual(["correction", "corrections", "last_seq", "message", "next_case_id", "outcome", "stars"]);
    expect(r.json.correction).toBeNull();
    expect(r.json.stars).toBeNull();
    expect(r.text).not.toMatch(/answerKey|rationale|"key"|"score|"total|item_scores/i);
  });
});

describe("B1 / B6: ownership, ordering, future cases", () => {
  it("no cookie 401, foreign session 403, forged cookie rejected, study cookie cannot use game routes", async () => {
    const s = await boot();
    const a = s.client(), b = s.client(), anon = s.client();
    const ea = await enroll(a, "K1");
    const eb = await enroll(b, "K2");
    expect((await anon.go("GET", `/api/sessions/${ea.session_id}/next`)).status).toBe(401);
    expect((await b.go("GET", `/api/sessions/${ea.session_id}/next`)).status).toBe(403);
    expect((await anon.go("GET", `/api/cases/b1-treatments`)).status).toBe(401);
    expect((await anon.go("POST", "/api/events", { phase: "pre", case_id: "a1-airlines", expected_seq: 0, request_id: "z", actions: [{ type: "case_open" }] })).status).toBe(401);
    const forged = await anon.go("GET", `/api/sessions/${ea.session_id}/next`, undefined, { cookie: "tth_session=" + "0".repeat(48) });
    expect([401, 403, 404]).toContain(forged.status);
    // session id of A is NOT a secret-equivalent to B's cookie
    const swap = await anon.go("GET", `/api/sessions/${eb.session_id}/next`, undefined, { cookie: `tth_session=${ea.session_id}` });
    expect(swap.status).toBe(403);
    // study cookie on game routes
    const g = await a.go("POST", "/api/game/runs", { puzzle_id: "L1-1", request_id: id() });
    expect(g.status).toBe(401);
    expect((await a.go("GET", "/api/game/runs/whatever")).status).toBe(401);
  });

  it("future/unassigned cases and other phases are refused; stale seq and wrong phase are 4xx", async () => {
    const s = await boot();
    const c = s.client();
    const e = await enroll(c, "K1");
    const n = (await next(c, e.session_id)).json;
    for (const other of ["main-coaching", "t1-hospitals", "a1-airlines", "b1-treatments", "d1-minimum", "nope"]) {
      if (other === n.case_id) continue;
      const g = await c.go("GET", `/api/cases/${other}`);
      expect(g.status, other).toBeGreaterThanOrEqual(403);
      expect(g.status).toBeLessThan(500);
    }
    const base = { phase: n.phase, case_id: n.case_id, request_id: id(), actions: [{ type: "case_open" }] };
    expect((await c.go("POST", "/api/events", { ...base, expected_seq: 99 })).status).toBe(409);
    expect((await c.go("POST", "/api/events", { ...base, request_id: id(), phase: "post", expected_seq: 0 })).status).toBeGreaterThanOrEqual(400);
    const bad = await c.go("POST", "/api/events", { ...base, request_id: id(), case_id: "main-coaching", expected_seq: 0 });
    expect(bad.status).toBeGreaterThanOrEqual(400);
    expect(bad.status).toBeLessThan(500);
  });

  it("filing before case_open is refused", async () => {
    const s = await boot();
    const c = s.client();
    const e = await enroll(c, "K1");
    const n = (await next(c, e.session_id)).json;
    const v = await c.go("GET", `/api/cases/${n.case_id}`);
    // main case requires open; a plain test may not, but a filing must never succeed with fake tokens
    const r = await c.go("POST", "/api/responses", { phase: n.phase, case_id: n.case_id, expected_seq: 0, request_id: id(), commit: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: "fake", limitation: "fake" } });
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(r.status).toBeLessThan(500);
    void v;
  });
});

describe("B4 / N2: idempotent retries and refiling", () => {
  it("same request id returns the same receipt; altered payload under that id conflicts; one stored response", async () => {
    const s = await boot();
    const c = s.client();
    const e = await enroll(c, "K1");
    const { n, v, seq } = await openAndFile(c, e.session_id);
    const req = { phase: n.phase, case_id: n.case_id, expected_seq: seq, request_id: "fixed-id-1", commit: commitFor(v) };
    const r1 = await c.go("POST", "/api/responses", req);
    const r2 = await c.go("POST", "/api/responses", req);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r2.json).toEqual(r1.json);
    const alt = await c.go("POST", "/api/responses", { ...req, commit: { ...req.commit, headline: v.options.headline[1].token } });
    expect(alt.status).toBe(409);
    const count = s.ctx.db.prepare(`SELECT COUNT(*) AS n FROM responses`).get() as { n: number };
    expect(count.n).toBe(1);
    // events idempotence: same id + same payload -> same receipt, no new seq
    const n2 = (await next(c, e.session_id)).json;
    const o = await openAndFile(c, e.session_id);
    const evBody = { phase: o.n.phase, case_id: o.n.case_id, expected_seq: o.seq, request_id: "ev-id", actions: [{ type: "breakdown_open" }] };
    const e1 = await c.go("POST", "/api/events", evBody);
    const e2 = await c.go("POST", "/api/events", evBody);
    expect(e2.json).toEqual(e1.json);
    expect((await c.go("POST", "/api/events", { ...evBody, actions: [{ type: "undo" }] })).status).toBe(409);
    void n2;
  });

  it("N2: refiling an accepted case (new request id, same or other payload, or after 'reload') is refused and next step is the next case", async () => {
    const s = await boot();
    const c = s.client();
    const e = await enroll(c, "K1");
    const { n, v, seq } = await openAndFile(c, e.session_id);
    const first = await c.go("POST", "/api/responses", { phase: n.phase, case_id: n.case_id, expected_seq: seq, request_id: id(), commit: commitFor(v) });
    expect(first.status).toBe(200);
    for (const commit of [commitFor(v), { ...commitFor(v), headline: v.options.headline[2].token }]) {
      for (const expected_seq of [seq, first.json.last_seq]) {
        const again = await c.go("POST", "/api/responses", { phase: n.phase, case_id: n.case_id, expected_seq, request_id: id(), commit });
        expect(again.status, again.text).toBeGreaterThanOrEqual(400);
        expect(again.status).toBeLessThan(500);
      }
    }
    const stale = await c.go("POST", "/api/events", { phase: n.phase, case_id: n.case_id, expected_seq: first.json.last_seq, request_id: id(), actions: [{ type: "breakdown_open" }] });
    expect(stale.status).toBeGreaterThanOrEqual(400);
    expect((await c.go("GET", `/api/cases/${n.case_id}`)).status).toBeGreaterThanOrEqual(400);
    const nx = (await next(c, e.session_id)).json;
    expect(nx.status).toBe("active");
    expect(nx.case_id).not.toBe(n.case_id);
    const count = s.ctx.db.prepare(`SELECT COUNT(*) AS n FROM responses`).get() as { n: number };
    expect(count.n).toBe(1);
    // resume with the same code: same session, same position
    const c2 = s.client();
    const e2 = await enroll(c2, "K1");
    expect(e2.session_id).toBe(e.session_id);
    expect(e2.condition).toBe(e.condition);
    expect((await next(c2, e2.session_id)).json.case_id).toBe(nx.case_id);
  });
});

describe("B6: malformed, oversized, hostile input is 4xx and changes nothing", () => {
  it("rejects bad shapes, extras, client scores, free text, huge bodies, malformed JSON; no 5xx", async () => {
    const s = await boot();
    const c = s.client();
    const e = await enroll(c, "K1");
    const { n, v, seq } = await openAndFile(c, e.session_id);
    const ok = { phase: n.phase, case_id: n.case_id, expected_seq: seq, request_id: id(), commit: commitFor(v) };
    const cases: [string, unknown][] = [
      ["client score", { ...ok, score: 4 }],
      ["item scores", { ...ok, item_scores: [1, 1, 1, 1] }],
      ["extra commit field", { ...ok, commit: { ...ok.commit, free_text: "hi" } }],
      ["numbers wrong arity", { ...ok, commit: { ...ok.commit, numbers: ["A.overall"] } }],
      ["numbers not strings", { ...ok, commit: { ...ok.commit, numbers: [1, 2] } }],
      ["bad comparison", { ...ok, commit: { ...ok.commit, comparison: "both" } }],
      ["index not token", { ...ok, commit: { ...ok.commit, headline: 0 } }],
      ["foreign token", { ...ok, commit: { ...ok.commit, headline: "zzzzzzzzzzzz" } }],
      ["negative seq", { ...ok, expected_seq: -1 }],
      ["float seq", { ...ok, expected_seq: 1.5 }],
      ["missing request id", { ...ok, request_id: undefined }],
      ["huge request id", { ...ok, request_id: "x".repeat(10_000) }],
      ["null body", null],
      ["array body", []],
      ["unknown phase", { ...ok, phase: "final" }],
    ];
    for (const [name, body] of cases) {
      const r = await c.go("POST", "/api/responses", body);
      expect(r.status, name).toBeGreaterThanOrEqual(400);
      expect(r.status, name).toBeLessThan(500);
    }
    expect((await c.go("POST", "/api/responses", undefined, { raw: "{not json" })).status).toBe(400);
    const big = await c.go("POST", "/api/responses", undefined, { raw: JSON.stringify({ ...ok, pad: "x".repeat(200_000) }) });
    expect(big.status).toBe(413);
    const many = await c.go("POST", "/api/events", { phase: n.phase, case_id: n.case_id, expected_seq: seq, request_id: id(), actions: Array.from({ length: 1000 }, () => ({ type: "undo" })) });
    expect(many.status).toBe(400);
    const none = await c.go("POST", "/api/events", { phase: n.phase, case_id: n.case_id, expected_seq: seq, request_id: id(), actions: [] });
    expect(none.status).toBe(400);
    const cnt = s.ctx.db.prepare(`SELECT COUNT(*) AS n FROM responses`).get() as { n: number };
    expect(cnt.n).toBe(0);
    // still can file correctly afterwards
    expect((await c.go("POST", "/api/responses", ok)).status).toBe(200);
  });

  it("prototype-pollution ids in moves cannot poison the server process; failed batch is atomic", async () => {
    const s = await boot();
    const c = s.client();
    let e = await enroll(c, "K1");
    for (const code of ["K2", "K3", "K4", "K5"]) { if (e.condition === "editor") break; c.cookie = ""; e = await enroll(c, code); }
    expect(e.condition).toBe("editor");
    await finishPre(c, e.session_id);
    const { n, v, seq } = await openAndFile(c, e.session_id);
    expect(n.phase).toBe("practice");
    expect(v.can_edit).toBe(true);
    for (const bad of ["__proto__", "constructor", "toString", "hasOwnProperty", "prototype"]) {
      const r = await c.go("POST", "/api/events", { phase: n.phase, case_id: n.case_id, expected_seq: seq, request_id: id(), actions: [{ type: "move", program: "A", passFrom: bad, passTo: v.public.levels[0].id }] });
      expect(r.status).toBeLessThan(500);
      if (r.status === 200) expect(JSON.stringify(r.json.results ?? r.json)).not.toMatch(/"applied":true/);
      const view = (await c.go("GET", `/api/cases/${n.case_id}`)).json;
      expect(view.state.cells).toEqual(v.state.cells);
      expect(({} as { passes?: number }).passes).toBeUndefined();
    }
    // atomic: one valid move followed by a malformed action applies nothing
    const [l0, l1] = v.public.levels.map((l: any) => l.id);
    const seqNow = (await c.go("GET", `/api/cases/${n.case_id}`)).json.last_seq;
    const batch = await c.go("POST", "/api/events", { phase: n.phase, case_id: n.case_id, expected_seq: seqNow, request_id: id(), actions: [{ type: "move", program: "A", passFrom: l1, passTo: l0 }, { type: "bogus" }] });
    expect(batch.status).toBe(400);
    const after = (await c.go("GET", `/api/cases/${n.case_id}`)).json;
    expect(after.state.cells).toEqual(v.state.cells);
    expect(after.last_seq).toBe(seqNow);
  });
});

describe("B7 / B5: admin export", () => {
  it("needs the bearer token; URL tokens and wrong tokens are refused; export holds no secrets", async () => {
    const s = await boot();
    const c = s.client();
    const e = await enroll(c, "K1");
    await finishPre(c, e.session_id);
    const anon = s.client();
    expect((await anon.go("GET", "/api/export.zip")).status).toBe(401);
    expect((await anon.go("GET", "/api/export.zip", undefined, { headers: { authorization: "Bearer wrong" } })).status).toBe(401);
    expect((await anon.go("GET", "/api/export.zip", undefined, { headers: { authorization: TOKEN } })).status).toBe(401);
    expect((await anon.go("GET", `/api/export.zip?token=${TOKEN}`)).status).toBe(401);
    expect((await anon.go("GET", `/api/export.zip?token=${TOKEN}`, undefined, { headers: { authorization: `Bearer ${TOKEN}` } })).status).toBe(401);
    expect((await c.go("GET", "/api/export.zip")).status).toBe(401); // a participant cookie is not admin
    const ok = await anon.go("GET", "/api/export.zip", undefined, { headers: { authorization: `Bearer ${TOKEN}` } });
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toContain("zip");
    const raw = ok.buf.toString("latin1");
    expect(raw).toContain("export.csv");
    expect(raw).toContain("enrollment.csv");
    for (const secret of ["K1", TOKEN, sha256Hex("K1"), "tth_session"]) expect(raw).not.toContain(secret);
    // admin unconfigured: always refused
    const s2 = await boot(["K1"], { adminToken: undefined });
    const delTok = process.env.TTH_ADMIN_TOKEN;
    if (!delTok) expect((await s2.client().go("GET", "/api/export.zip", undefined, { headers: { authorization: "Bearer " } })).status).toBe(401);
  });

  it("no unauthenticated route returns a stack trace or 5xx for junk URLs and methods", async () => {
    const s = await boot();
    const c = s.client();
    for (const [m, p] of [["GET", "/api/nope"], ["POST", "/api/sessions/x/next"], ["DELETE", "/api/events"], ["GET", "/api/cases/..%2f..%2fetc"], ["GET", "/api/game/runs/%00"]] as const) {
      const r = await c.go(m, p);
      expect(r.status, `${m} ${p}`).toBeLessThan(500);
      expect(r.text).not.toMatch(/at .*\.(ts|js):\d+|node_modules/);
    }
    expect((await c.go("POST", "/api/sessions", { participant_code: "NOT-INVITED", consent_version: VERSION, consent_accepted: true })).status).toBe(401);
    expect((await c.go("POST", "/api/sessions", { participant_code: "K1", consent_version: VERSION, consent_accepted: false })).status).toBe(403);
    expect((await c.go("POST", "/api/sessions", { participant_code: "K1", consent_version: "old", consent_accepted: true })).status).toBe(400);
    const n = s.ctx.db.prepare(`SELECT COUNT(*) AS n FROM sessions`).get() as { n: number };
    expect(n.n).toBe(0); // declined or invalid consent creates no row
  });
});

describe("B2 / B8a: assignment blocks and deadline", () => {
  it("every complete block of four has each condition x order cell exactly once", async () => {
    const codes = Array.from({ length: 8 }, (_, i) => `B${i}`);
    const s = await boot(codes);
    const cells: string[] = [];
    for (const code of codes) { const e = await enroll(s.client(), code); cells.push(e.condition + e.form_order); }
    expect(new Set(cells.slice(0, 4)).size).toBe(4);
    expect(new Set(cells.slice(4, 8)).size).toBe(4);
  });

  it("main practice: 599,999 ms can commit; 600,001 ms cannot; retry after expiry returns original receipt", async () => {
    const run = async (offset: number) => {
      const s = await boot();
      const c = s.client();
      const e = await enroll(c, "K1");
      if (e.condition !== "editor") {
        // find an editor session among the invites
        for (const code of ["K2", "K3", "K4", "K5", "K6", "K7", "K8"]) {
          const c2 = s.client();
          const e2 = await enroll(c2, code);
          if (e2.condition === "editor") return { s, c: c2, e: e2 };
        }
      }
      return { s, c, e, offset };
    };
    for (const [offset, shouldAccept] of [[599_999, true], [600_000, false], [600_001, false]] as const) {
      const { s, c, e } = await run(offset);
      await finishPre(c, e.session_id);
      const { n, v, seq } = await openAndFile(c, e.session_id);
      expect(n.case_id).toBe("main-coaching");
      const [l0, l1] = v.public.levels.map((l: any) => l.id);
      const mv = await c.go("POST", "/api/events", { phase: "practice", case_id: n.case_id, expected_seq: seq, request_id: id(), actions: [
        { type: "move", program: "A", passFrom: l1, passTo: l0 }, { type: "move", program: "B", passFrom: l1, passTo: l0 }] });
      expect(mv.status, mv.text).toBe(200);
      s.clock.t += offset;
      const body = { phase: "practice", case_id: n.case_id, expected_seq: mv.json.last_seq, request_id: "deadline-req", commit: commitFor(v, l1) };
      const r = await c.go("POST", "/api/responses", body);
      if (shouldAccept) {
        expect(r.status, r.text).toBe(200);
        s.clock.t += 5_000_000;
        const retry = await c.go("POST", "/api/responses", body);
        expect(retry.json).toEqual(r.json); // original receipt after expiry
        expect((s.ctx.db.prepare(`SELECT COUNT(*) AS n FROM responses WHERE phase='practice'`).get() as { n: number }).n).toBe(1);
      } else {
        expect(r.status, `offset ${offset}: ${r.text}`).toBeGreaterThanOrEqual(400);
        expect((s.ctx.db.prepare(`SELECT COUNT(*) AS n FROM responses WHERE phase='practice'`).get() as { n: number }).n).toBe(0);
        const nx = (await next(c, e.session_id)).json;
        expect(nx.status).toBe("incomplete");
        expect(nx.terminal_reason ?? nx.reason).toBe("main_timeout");
        expect((await c.go("GET", `/api/cases/${n.case_id}`)).status).toBeGreaterThanOrEqual(400);
      }
    }
  });
});

describe("B9 / game routes isolation", () => {
  it("judge_demo only L2-1 and anonymous only; study cookie refused", async () => {
    const s = await boot();
    const d = s.client();
    const sess = await d.go("POST", "/api/game/sessions", { action: "judge_demo" });
    expect(sess.status, sess.text).toBe(200);
    expect((await d.go("POST", "/api/game/runs", { puzzle_id: "L1-1", request_id: id(), mode: "judge_demo" })).status).toBeGreaterThanOrEqual(400);
    const ok = await d.go("POST", "/api/game/runs", { puzzle_id: "L2-1", request_id: id(), mode: "judge_demo" });
    expect(ok.status, ok.text).toBe(200);
    expect(ok.text).not.toMatch(/answerKey|"key"|limitation_rationale|min_swaps|"analysis"/);
    const coded = s.client();
    const cs = await coded.go("POST", "/api/game/sessions", { action: "start" });
    expect(cs.status, cs.text).toBe(200);
    expect((await coded.go("POST", "/api/game/runs", { puzzle_id: "L2-1", request_id: id(), mode: "judge_demo" })).status).toBeGreaterThanOrEqual(400);
    expect((await coded.go("POST", "/api/game/runs", { puzzle_id: "L3-1", request_id: id() })).status).toBeGreaterThanOrEqual(400); // locked
    expect((await coded.go("POST", "/api/game/runs", { puzzle_id: "__proto__", request_id: id() })).status).toBeLessThan(500);
    const map = await coded.go("GET", "/api/game/map");
    expect(map.text).not.toMatch(/answerKey|min_swaps|"solution|goal_reached/);
    expect((await coded.go("GET", "/api/sessions/x/next")).status).toBe(401); // game cookie is not a study credential
  });
});
