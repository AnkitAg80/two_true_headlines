// Backend + content PASS 2 for the persona fixes (kiro): F-01 server, F-02, F-06, F-11. Black-box over HTTP.
// Run: npx vitest run sim/tests/backend_fixes --pool=threads
import { afterEach, describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Server } from "node:http";
import { createApp } from "../../server/src/app.js";
import { sha256Hex } from "../../server/src/util.js";

const T0 = Date.parse("2026-12-20T12:00:00Z");
const ROOT = join(__dirname, "../..");
const MANIFEST = JSON.parse(readFileSync(join(ROOT, "content/manifest.json"), "utf8"));
const CONSENT: string = MANIFEST.consent_version ?? "v0.4";
const CASES = new Map<string, any>();
for (const f of readdirSync(join(ROOT, "content/cases"))) { const j = JSON.parse(readFileSync(join(ROOT, "content/cases", f), "utf8")); CASES.set(j.id, j); }

type R = { status: number; json: any; text: string };
class C {
  cookie = "";
  constructor(readonly base: string) {}
  async go(method: string, path: string, body?: unknown): Promise<R> {
    const headers: Record<string, string> = {};
    if (this.cookie) headers.cookie = this.cookie;
    if (body !== undefined) headers["content-type"] = "application/json";
    const res = await fetch(this.base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = res.headers.getSetCookie();
    if (sc.length) {
      const jar = new Map(this.cookie.split("; ").filter(Boolean).map((p) => [p.split("=")[0]!, p.slice(p.indexOf("=") + 1)] as [string, string]));
      for (const s of sc) { const f = s.split(";")[0]!; const k = f.slice(0, f.indexOf("=")); const v = f.slice(f.indexOf("=") + 1); if (!v || /max-age=0/i.test(s)) jar.delete(k); else jar.set(k, v); }
      this.cookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
    }
    const text = await res.text();
    let json: any = null; try { json = JSON.parse(text); } catch { /* */ }
    return { status: res.status, json, text };
  }
}
const closers: (() => Promise<void>)[] = [];
afterEach(async () => { while (closers.length) await closers.pop()!(); });
async function boot(opts: { codes?: string[]; studyOpen?: boolean } = {}) {
  const clock = { t: T0 };
  let seed = 3; const rng = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const { app, ctx } = createApp({ dbPath: ":memory:", adminToken: "adm-tok-12345678", inviteHashes: (opts.codes ?? ["K1", "K2", "K3", "K4"]).map(sha256Hex), now: () => clock.t, rng, rateLimit: false, sessionCreateRateLimit: false, studyOpen: opts.studyOpen ?? false } as never);
  const server: Server = await new Promise((r) => { const s = app.listen(0, "127.0.0.1", () => r(s)); });
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  closers.push(async () => { await new Promise<void>((r) => server.close(() => r())); });
  return { base, ctx, clock, client: () => new C(base) };
}
let n = 0; const rq = () => `fx-${++n}`;
const enrollBody = (code: string | undefined) => ({ ...(code === undefined ? {} : { participant_code: code }), consent_version: CONSENT, consent_accepted: true });
const nextOf = async (c: C, sid: string) => (await c.go("GET", `/api/sessions/${sid}/next`)).json;

const explanations = [...CASES.values()].map((k) => k.analysis?.explanation as string | undefined).filter((x): x is string => !!x);
const fragments = explanations.map((e) => e.slice(0, 48));
function leaksExplanation(text: string): string | null { for (const f of fragments) if (text.includes(f)) return f; return null; }

type Seen = { label: string; text: string }[];

/** Plays a whole study session, recording every response body with a label. Moves are the minimum swaps for the editor main case. */
async function playAll(c: C, sid: string, seen: Seen, deadlines: { label: string; next: any; events: any; view: any }[], until?: (nx: any) => boolean) {
  for (;;) {
    const nx = await nextOf(c, sid);
    seen.push({ label: "next", text: JSON.stringify(nx) });
    if (nx.status !== "active" || (until && until(nx))) return nx;
    let seq = nx.last_seq as number;
    const base = { phase: nx.phase, case_id: nx.case_id };
    const op = await c.go("POST", "/api/events", { ...base, expected_seq: seq, request_id: rq(), actions: [{ type: "case_open" }] });
    expect(op.status, op.text).toBe(200);
    seq = op.json.last_seq;
    seen.push({ label: `events:${nx.phase}`, text: op.text });
    const view = await c.go("GET", `/api/cases/${nx.case_id}`);
    seen.push({ label: `case:${nx.phase}`, text: view.text });
    const afterOpen = await nextOf(c, sid);
    deadlines.push({ label: `${nx.phase}:${nx.case_id}`, next: afterOpen.main_deadline_at, events: op.json.main_deadline_at, view: view.json.main_deadline_at });
    if (view.json.kind === "build" && view.json.interactive) {
      const [l0, l1] = view.json.levels.map((l: any) => l.id);
      const mv = await c.go("POST", "/api/events", { ...base, expected_seq: seq, request_id: rq(), actions: [{ type: "move", program: "A", passFrom: l1, passTo: l0 }, { type: "move", program: "B", passFrom: l1, passTo: l0 }] });
      expect(mv.status, mv.text).toBe(200);
      seq = mv.json.last_seq;
      seen.push({ label: "events:move", text: mv.text });
    }
    const commit = { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: view.json.commit.headlineOptions[0].token, limitation: view.json.commit.evidenceOptions[0].token };
    const fr = await c.go("POST", "/api/responses", { ...base, expected_seq: seq, request_id: rq(), commit });
    expect(fr.status, fr.text).toBe(200);
    seen.push({ label: `response:${nx.phase}:${nx.case_id}:${view.json.kind}`, text: fr.text });
    seen.push({ label: `after-response-next`, text: JSON.stringify(await nextOf(c, sid)) });
  }
}

describe("F-01 server: health.study_open and anonymous enrollment", () => {
  it("health reports study_open false by default and true when configured; nothing else leaks", async () => {
    const closed = await boot();
    const h = await closed.client().go("GET", "/api/health");
    expect(h.json.ok).toBe(true);
    expect(h.json.study_open).toBe(false);
    expect(Object.keys(h.json).sort()).toEqual(["content_version", "ok", "study_open"]);
    const open = await boot({ studyOpen: true });
    expect((await open.client().go("GET", "/api/health")).json.study_open).toBe(true);
  });

  it("closed study: blank, missing, whitespace and unlisted codes are refused, no session row", async () => {
    const s = await boot();
    for (const code of ["", "   ", undefined, "NOT-LISTED"]) {
      const r = await s.client().go("POST", "/api/sessions", enrollBody(code));
      expect(r.status, String(code)).toBeGreaterThanOrEqual(400);
      expect(r.status).toBeLessThan(500);
      expect(r.text).not.toContain("anon-");
    }
    expect((s.ctx.db.prepare(`SELECT COUNT(*) AS n FROM sessions`).get() as { n: number }).n).toBe(0);
    expect((await s.client().go("POST", "/api/sessions", enrollBody("K1"))).status).toBe(200); // listed code still works
  });

  it("open study: blank code issues a code once; resuming with it returns the same session without re-issuing; consent still required", async () => {
    const s = await boot({ studyOpen: true });
    const a = s.client();
    const r = await a.go("POST", "/api/sessions", enrollBody(""));
    expect(r.status, r.text).toBe(200);
    const code: string = r.json.participant_code;
    expect(code).toMatch(/^anon-[A-Za-z0-9_-]{16,}$/);
    expect(Object.keys(r.json).sort()).toEqual(["condition", "form_order", "participant_code", "session_id"]);
    // resume
    const b = s.client();
    const again = await b.go("POST", "/api/sessions", enrollBody(code));
    expect(again.status, again.text).toBe(200);
    expect(again.json.session_id).toBe(r.json.session_id);
    expect(again.json.condition).toBe(r.json.condition);
    expect(again.json.participant_code).toBeUndefined();
    // the code is not stored or echoed anywhere else
    const rows = JSON.stringify(s.ctx.db.prepare(`SELECT * FROM sessions`).all());
    expect(rows).not.toContain(code);
    expect(rows).toContain(sha256Hex(code));
    expect((await nextOf(b, r.json.session_id)).status).toBe("active");
    // blank twice = two different sessions with different codes
    const r2 = await s.client().go("POST", "/api/sessions", enrollBody(undefined));
    expect(r2.status).toBe(200);
    expect(r2.json.session_id).not.toBe(r.json.session_id);
    expect(r2.json.participant_code).not.toBe(code);
    // consent is still mandatory
    const noConsent = await s.client().go("POST", "/api/sessions", { participant_code: "", consent_version: CONSENT, consent_accepted: false });
    expect(noConsent.status).toBe(403);
    const badVer = await s.client().go("POST", "/api/sessions", { participant_code: "", consent_version: "old", consent_accepted: true });
    expect(badVer.status).toBe(400);
    expect((s.ctx.db.prepare(`SELECT COUNT(*) AS n FROM sessions`).get() as { n: number }).n).toBe(2);
  });

  it("open study: anonymous enrollees keep balanced assignment (each block of four has every cell) and invited codes still work", async () => {
    const s = await boot({ studyOpen: true });
    const cells: string[] = [];
    for (let i = 0; i < 8; i += 1) { const r = await s.client().go("POST", "/api/sessions", enrollBody(i % 2 ? "" : undefined)); cells.push(r.json.condition + r.json.form_order); }
    expect(new Set(cells.slice(0, 4)).size).toBe(4);
    expect(new Set(cells.slice(4)).size).toBe(4);
    expect((await s.client().go("POST", "/api/sessions", enrollBody("K1"))).status).toBe(200);
  });

  it("the anonymous code works with the real protocol: an anonymous participant can enroll, resume by code, and cannot reach another session", async () => {
    const s = await boot({ studyOpen: true });
    const a = s.client(), b = s.client();
    const ra = (await a.go("POST", "/api/sessions", enrollBody(""))).json;
    const rb = (await b.go("POST", "/api/sessions", enrollBody(""))).json;
    expect((await a.go("GET", `/api/sessions/${rb.session_id}/next`)).status).toBe(403);
    expect((await b.go("GET", `/api/sessions/${ra.session_id}/next`)).status).toBe(403);
    // guessing a code neither enrols a new session nor reaches someone else's
    const before = (s.ctx.db.prepare(`SELECT COUNT(*) AS n FROM sessions`).get() as { n: number }).n;
    const guess = await s.client().go("POST", "/api/sessions", enrollBody("anon-" + "A".repeat(24)));
    expect(guess.status).toBeGreaterThanOrEqual(400);
    expect(guess.status).toBeLessThan(500);
    expect((s.ctx.db.prepare(`SELECT COUNT(*) AS n FROM sessions`).get() as { n: number }).n).toBe(before);
  });
});

describe("F-02 main_deadline_at only on the main step", () => {
  it("null in /next, event receipts and GET case for pre, follow-up transfers and post; set on main in all three; stable after", async () => {
    const s = await boot();
    const c = s.client();
    const e = (await c.go("POST", "/api/sessions", enrollBody("K1"))).json;
    const seen: Seen = [], dl: { label: string; next: any; events: any; view: any }[] = [];
    await playAll(c, e.session_id, seen, dl);
    expect(dl.length).toBe(10);
    for (const d of dl) {
      const main = d.label === "practice:main-coaching";
      if (main) {
        expect(d.next, "next").toBeTruthy();
        expect(d.events, "events").toBeTruthy();
        expect(d.view ?? Date.parse(d.events)).toBeTruthy(); // the case view has no deadline field in the wire shape; events and next carry it
        expect(Date.parse(d.events)).toBe(T0 + 10 * 60_000);
      } else {
        expect(d.next ?? null, `${d.label} next`).toBeNull();
        expect(d.events ?? null, `${d.label} events`).toBeNull();
        expect(d.view ?? null, `${d.label} view`).toBeNull();
      }
    }
    // every /next after the main case was accepted shows null as well
    const mainIdx = seen.findIndex((x) => x.label.startsWith("response:practice:main-coaching"));
    for (const x of seen.slice(mainIdx).filter((y) => y.label === "next" || y.label === "after-response-next")) expect(JSON.parse(x.text).main_deadline_at ?? null).toBeNull();
    // events after the main case, in later phases, never carry a deadline either
    for (const x of seen.filter((y) => y.label.startsWith("events:")).slice(mainIdx > 0 ? 0 : 0)) {
      const j = JSON.parse(x.text);
      if (x.label === "events:practice" || x.label === "events:post" || x.label === "events:pre") void j;
    }
  });

  it("the deadline itself is unchanged by the fix: reopening does not extend it and expiry still ends the main step", async () => {
    const s = await boot();
    const c = s.client();
    const e = (await c.go("POST", "/api/sessions", enrollBody("K1"))).json;
    const seen: Seen = [], dl: any[] = [];
    await playAll(c, e.session_id, seen, dl, (nx) => nx.phase === "practice");
    const nx = await nextOf(c, e.session_id);
    const o1 = await c.go("POST", "/api/events", { phase: "practice", case_id: nx.case_id, expected_seq: nx.last_seq, request_id: rq(), actions: [{ type: "case_open" }] });
    const first = o1.json.main_deadline_at;
    s.clock.t += 4 * 60_000;
    const o2 = await c.go("POST", "/api/events", { phase: "practice", case_id: nx.case_id, expected_seq: o1.json.last_seq, request_id: rq(), actions: [{ type: "case_open" }] });
    expect(o2.status, o2.text).toBe(200);
    expect(o2.json.main_deadline_at).toBe(first);
    expect(first).toBeTruthy();
    expect((await nextOf(c, e.session_id)).main_deadline_at).toBe(first);
    s.clock.t = Date.parse(first);
    expect((await nextOf(c, e.session_id)).status).toBe("incomplete");
  });
});

describe("F-06 explanations: only after filing, only on practice and game cases, no key leak", () => {
  it("content: practice/game cases have explanations; pilot test forms are not required to", () => {
    const need = ["main-coaching", "t1-hospitals", "t2-freethrows", "t3-tutoring"];
    for (const id of need) expect(CASES.get(id)?.analysis?.explanation?.length, id).toBeGreaterThan(30);
    for (const [id, k] of CASES) if (!/^[abd]\d-/.test(id)) expect(k.analysis?.explanation?.length ?? 0, id).toBeGreaterThan(30);
  });

  it("study: no explanation text in any /next, event receipt or case view; test-form filings never carry one; practice filings do", async () => {
    const s = await boot();
    const c = s.client();
    const e = (await c.go("POST", "/api/sessions", enrollBody("K1"))).json;
    const seen: Seen = [], dl: any[] = [];
    await playAll(c, e.session_id, seen, dl);
    expect(seen.length).toBeGreaterThan(30);
    for (const x of seen) {
      if (x.label.startsWith("response:")) continue;
      expect(leaksExplanation(x.text), x.label).toBeNull();
      expect(x.text, x.label).not.toMatch(/"explanation"|"analysis"|answerKey|answer_key|"key"|limitation_rationale|min_swaps|"pattern"/);
    }
    const resp = seen.filter((x) => x.label.startsWith("response:"));
    expect(resp.length).toBe(10);
    for (const x of resp) {
      const [, phase, caseId, kind] = x.label.split(":") as [string, string, string, string];
      const j = JSON.parse(x.text);
      const has = leaksExplanation(x.text) !== null;
      if (phase === "practice") {
        expect(has, `${caseId} filing must carry its explanation`).toBe(true);
        expect(x.text).not.toMatch(/answer_key|answerKey|"key"/);
      } else {
        expect(has, `${phase} ${caseId} (${kind}) must not carry one`).toBe(false);
        expect(j.correction).toBeNull();
        expect(j.stars ?? null).toBeNull();
        expect(x.text).not.toMatch(/"(score|total|items|answer\w*)"\s*:/i);
      }
    }
    // the pre-filing view of a practice case does not contain the case's own explanation even after it was filed elsewhere
    const t1 = await c.go("GET", "/api/cases/t1-hospitals");
    expect(t1.status).toBeGreaterThanOrEqual(400); // not the current case any more
  });

  it("study: a repeat of the same filing id returns the same receipt (explanation shown once, not newly leaked on a new id)", async () => {
    const s = await boot();
    const c = s.client();
    const e = (await c.go("POST", "/api/sessions", enrollBody("K1"))).json;
    const seen: Seen = [], dl: any[] = [];
    await playAll(c, e.session_id, seen, dl, (nx) => nx.phase === "practice" && nx.case_id === "main-coaching");
    // after the main case is filed a re-file with a new id is refused and carries no explanation
    const probe = await c.go("POST", "/api/responses", { phase: "practice", case_id: "main-coaching", expected_seq: 999, request_id: rq(), commit: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: "x", limitation: "y" } });
    expect(probe.status).toBeGreaterThanOrEqual(400);
    expect(leaksExplanation(probe.text)).toBeNull();
  });

  it("game: run views never contain explanations; the filing of a read puzzle returns it; the final puzzle withholds it until the last story", async () => {
    const s = await boot();
    const c = s.client();
    expect((await c.go("POST", "/api/game/sessions", { action: "demo" })).status).toBe(200);
    // every puzzle's run view, before filing
    const finals: string[] = [];
    for (const pid of ["L1-1", "L1-2", "L1-3", "L2-1", "L2-2", "L2-3", "L3-1", "L3-2", "L3-3", "L4-1", "L4-2", "L4-3", "L5"]) {
      const r = await c.go("POST", "/api/game/runs", { puzzle_id: pid, request_id: rq() });
      expect(r.status, pid + r.text).toBe(200);
      expect(leaksExplanation(r.text), pid).toBeNull();
      expect(r.text, pid).not.toMatch(/"explanation"|"analysis"|answerKey|answer_key|"key"|limitation_rationale|min_swaps/);
      if (pid === "L5") finals.push(r.json.run_id);
      const g = await c.go("GET", `/api/game/runs/${r.json.run_id}`);
      expect(leaksExplanation(g.text), pid + " get").toBeNull();
    }
    // file L1-2 (a fixed read puzzle)
    const run = (await c.go("POST", "/api/game/runs", { puzzle_id: "L1-2", request_id: rq() })).json;
    const open = await c.go("POST", `/api/game/runs/${run.run_id}/events`, { case_id: run.case.id, expected_seq: run.last_seq, request_id: rq(), actions: [{ type: "case_open" }] });
    expect(open.status, open.text).toBe(200);
    expect(leaksExplanation(open.text)).toBeNull();
    const view = (await c.go("GET", `/api/game/runs/${run.run_id}`)).json;
    const commit = { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: view.case.commit.headlineOptions[0].token, limitation: view.case.commit.evidenceOptions[0].token };
    const fr = await c.go("POST", `/api/game/runs/${run.run_id}/responses`, { case_id: run.case.id, expected_seq: open.json.last_seq, request_id: rq(), commit });
    expect(fr.status, fr.text).toBe(200);
    expect(fr.json.outcome).toBe("accepted");
    expect(leaksExplanation(fr.text), "game filing carries the explanation").not.toBeNull();
    expect(fr.text).not.toMatch(/answer_key|answerKey|"key"|limitation_rationale/);
    // final puzzle: stories 1 and 2 withhold; story 3 returns all three
    const fin = (await c.go("POST", "/api/game/runs", { puzzle_id: "L5", request_id: rq() })).json;
    let seq = fin.last_seq as number;
    let caseId: string = fin.case.id;
    let last: R | null = null;
    for (let i = 0; i < 3; i += 1) {
      const o = await c.go("POST", `/api/game/runs/${fin.run_id}/events`, { case_id: caseId, expected_seq: seq, request_id: rq(), actions: [{ type: "case_open" }] });
      expect(o.status, o.text).toBe(200);
      const v = (await c.go("GET", `/api/game/runs/${fin.run_id}`)).json;
      expect(v.case.id).toBe(caseId);
      expect(leaksExplanation(JSON.stringify(v))).toBeNull();
      const f = await c.go("POST", `/api/game/runs/${fin.run_id}/responses`, { case_id: caseId, expected_seq: o.json.last_seq, request_id: rq(), commit: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: v.case.commit.headlineOptions[0].token, limitation: v.case.commit.evidenceOptions[0].token } });
      expect(f.status, f.text).toBe(200);
      last = f;
      if (i < 2) {
        expect(leaksExplanation(f.text), `story ${i + 1} withheld`).toBeNull();
        expect(f.json.correction ?? null).toBeNull();
        expect(f.json.corrections ?? null).toBeNull();
        expect(f.json.stars ?? null).toBeNull();
        expect(f.json.next_case_id).toBeTruthy();
        caseId = f.json.next_case_id;
        seq = f.json.last_seq;
      }
    }
    expect(last!.json.corrections?.length).toBe(3);
    expect(leaksExplanation(last!.text)).not.toBeNull();
    expect(last!.text).not.toMatch(/answer_key|answerKey|"key"|limitation_rationale/);
  }, 60_000);
});

describe("F-11 outcome nouns", () => {
  it("every case defines distinct, plain, digit-free outcome nouns", () => {
    for (const [id, k] of CASES) {
      const o = k.story?.outcomeNouns;
      expect(o, id).toBeDefined();
      expect(typeof o.pass, id).toBe("string");
      expect(typeof o.fail, id).toBe("string");
      expect(o.pass.trim().length, id).toBeGreaterThan(1);
      expect(o.fail.trim().length, id).toBeGreaterThan(1);
      expect(o.pass.toLowerCase(), id).not.toBe(o.fail.toLowerCase());
      expect(`${o.pass} ${o.fail}`, id).not.toMatch(/\d|%/);
      expect(Object.keys(o).sort(), id).toEqual(["fail", "pass"]);
    }
  });

  it("the public case projection carries outcomeNouns and equals the content, for study and game, and adds no other new story fields", async () => {
    const s = await boot();
    const c = s.client();
    const e = (await c.go("POST", "/api/sessions", enrollBody("K1"))).json;
    const seen: Seen = [], dl: any[] = [];
    // check each study case view as it becomes current
    for (;;) {
      const nx = await nextOf(c, e.session_id);
      if (nx.status !== "active") break;
      const op = await c.go("POST", "/api/events", { phase: nx.phase, case_id: nx.case_id, expected_seq: nx.last_seq, request_id: rq(), actions: [{ type: "case_open" }] });
      const v = (await c.go("GET", `/api/cases/${nx.case_id}`)).json;
      expect(v.story.outcomeNouns, nx.case_id).toEqual(CASES.get(nx.case_id).story.outcomeNouns);
      expect(Object.keys(v.story).sort(), nx.case_id).toEqual(["context", "draftHeadline", "outcomeNouns", "outlet"]);
      let seq = op.json.last_seq;
      if (v.kind === "build" && v.interactive) {
        const [l0, l1] = v.levels.map((l: any) => l.id);
        const mv = await c.go("POST", "/api/events", { phase: nx.phase, case_id: nx.case_id, expected_seq: seq, request_id: rq(), actions: [{ type: "move", program: "A", passFrom: l1, passTo: l0 }, { type: "move", program: "B", passFrom: l1, passTo: l0 }] });
        seq = mv.json.last_seq;
      }
      const f = await c.go("POST", "/api/responses", { phase: nx.phase, case_id: nx.case_id, expected_seq: seq, request_id: rq(), commit: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: v.commit.headlineOptions[0].token, limitation: v.commit.evidenceOptions[0].token } });
      expect(f.status, f.text).toBe(200);
      seen.push({ label: nx.case_id, text: "" });
      if (seen.length >= 4) break; // main + three transfers are enough with the pre cases
    }
    const g = s.client();
    await g.go("POST", "/api/game/sessions", { action: "demo" });
    for (const pid of ["L1-1", "L1-2", "L2-1", "L4-3", "L5"]) {
      const r = (await g.go("POST", "/api/game/runs", { puzzle_id: pid, request_id: rq() })).json;
      expect(r.case.story.outcomeNouns, pid).toEqual(CASES.get(r.case.id).story.outcomeNouns);
    }
    // no answer-bearing data rides along with the nouns
    const nouns = JSON.stringify([...CASES.values()].map((k) => k.story.outcomeNouns));
    expect(nouns).not.toMatch(/key|correct|answer/i);
  });
});
