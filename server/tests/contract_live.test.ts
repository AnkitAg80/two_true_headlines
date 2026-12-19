import { mkdtempSync, rmSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createLiveClient } from "../../web/src/api/live.js";
import type { ApiClient, PublicCaseView } from "../../web/src/types.js";
import { CONSENT_VERSION } from "../../web/src/version.js";
import { createApp } from "../src/app.js";
import type { Case } from "../src/types.js";
import { seededRandom, sha256Hex } from "../src/util.js";

const START_TIME = Date.parse("2026-12-20T12:00:00.000Z");
const realFetch = globalThis.fetch;

/** Per-test cookie jar wrapper so createLiveClient() talks directly to an ephemeral HTTP server. */
function installFetchBridge(baseUrl: string): { resetCookies: () => void } {
  const jar = new Map<string, string>();
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const url = raw.startsWith("/") ? `${baseUrl}${raw}` : raw;
    const headers = new Headers(init?.headers);
    if (jar.size > 0 && !headers.has("cookie")) {
      headers.set(
        "cookie",
        [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; "),
      );
    }
    const res = await realFetch(url, { ...init, headers });
    for (const sc of res.headers.getSetCookie()) {
      const first = sc.split(";")[0]!;
      const eq = first.indexOf("=");
      if (eq <= 0) continue;
      const k = first.slice(0, eq);
      const v = first.slice(eq + 1);
      if (!v || /max-age=0/i.test(sc)) jar.delete(k);
      else jar.set(k, v);
    }
    return res;
  }) as typeof fetch;
  return {
    resetCookies: () => jar.clear(),
  };
}

function solveTokens(
  ctx: ReturnType<typeof createApp>["ctx"],
  view: PublicCaseView,
): { comparison: "overall" | "by_level"; numbers: [string, string]; headline: string; limitation: string } {
  const kase = ctx.content.cases.get(view.id)!;
  const rendered = ctx.engine.renderOptions(kase);
  const hLabel = rendered.headlineOptions[kase.answerKey.headline]!;
  const eLabel = rendered.evidenceOptions[kase.answerKey.limitation]!;
  const headline = view.commit.headlineOptions.find((o) => o.label === hLabel)!.token;
  const limitation = view.commit.evidenceOptions.find((o) => o.label === eLabel)!.token;
  return {
    comparison: kase.answerKey.comparison,
    numbers: [kase.answerKey.numbers[0], kase.answerKey.numbers[1]],
    headline,
    limitation,
  };
}

function bfsSwaps(
  ctx: ReturnType<typeof createApp>["ctx"],
  kase: Case,
): Array<{ type: "move"; program: "A" | "B"; passFrom: string; passTo: string }> {
  if (kase.kind !== "build") return [];
  const start = ctx.engine.initialState(kase);
  if (ctx.engine.checkGoal(start, kase.goal).met) return [];
  const levelIds = kase.levels.map((l) => l.id);
  const key = (s: typeof start) =>
    levelIds.map((id) => `${s.cells.A[id]!.passes}:${s.cells.A[id]!.size}|${s.cells.B[id]!.passes}:${s.cells.B[id]!.size}`).join(";");
  const seen = new Set<string>([key(start)]);
  const queue = [{ state: start, path: [] as Array<{ type: "move"; program: "A" | "B"; passFrom: string; passTo: string }> }];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const program of ["A", "B"] as const) {
      for (const passFrom of levelIds) {
        for (const passTo of levelIds) {
          if (passFrom === passTo) continue;
          const res = ctx.engine.applyMove(cur.state, { program, passFrom, passTo });
          if (!res.ok) continue;
          const k = key(res.state);
          if (seen.has(k)) continue;
          seen.add(k);
          const nextPath = [...cur.path, { type: "move" as const, program, passFrom, passTo }];
          if (ctx.engine.checkGoal(res.state, kase.goal).met) return nextPath;
          queue.push({ state: res.state, path: nextPath });
        }
      }
    }
  }
  throw new Error(`No BFS solution for ${kase.id}`);
}

const cleanup: Array<() => Promise<void>> = [];

beforeEach(() => {
  globalThis.fetch = realFetch;
});

afterEach(async () => {
  globalThis.fetch = realFetch;
  while (cleanup.length > 0) {
    await cleanup.pop()!();
  }
});

async function start(opts: { dbPath?: string; invites?: string[]; seed?: number } = {}) {
  const nowRef = { value: START_TIME };
  const { app, ctx } = createApp({
    dbPath: opts.dbPath ?? ":memory:",
    inviteHashes: (opts.invites ?? ["LIVE-INVITE-1"]).map((c) => sha256Hex(c)),
    now: () => nowRef.value,
    rng: seededRandom(opts.seed ?? 99),
    rateLimit: false,
    sessionCreateRateLimit: false,
  });
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    ctx.db.close();
  };
  cleanup.push(close);
  return { baseUrl, ctx, nowRef, close };
}

describe("Live client contract (web/src/api/live.ts -> real server)", () => {
  it("drives full coded game (start -> map -> L1 -> restart -> resume -> L2 build) and judge_demo via createLiveClient()", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tth-contract-"));
    cleanup.push(async () => rmSync(dir, { recursive: true, force: true }));
    const dbPath = join(dir, "live.sqlite");

    const srv = await start({ dbPath, seed: 12 });
    const bridge = installFetchBridge(srv.baseUrl);
    const client: ApiClient = createLiveClient();

    expect((await client.health()).ok).toBe(true);

    // 1. Coded game start
    const gs = await client.createGameSession({ action: "start" });
    expect(gs.mode).toBe("coded");
    expect(gs.player_id).toBeTruthy();
    expect(gs.resume_code).toBeTruthy();

    // 2. Map shows server progress, L1 unlocked, L2 locked
    const map1 = await client.gameMap();
    expect(map1.progress_source).toBe("server");
    const l1 = map1.levels.find((l) => l.level_id === "L1")!;
    const l2 = map1.levels.find((l) => l.level_id === "L2")!;
    expect(l1.puzzles.every((p) => p.locked === false)).toBe(true);
    expect(l2.puzzles.every((p) => p.locked === true)).toBe(true);

    // 3. Play L1-1, L1-2, L1-3 via live client
    for (const pid of ["L1-1", "L1-2", "L1-3"]) {
      const started = await client.startRun({ puzzle_id: pid, request_id: `start-${pid}` });
      expect(started.puzzle_id).toBe(pid);
      expect(started.story_count).toBe(1);
      expect(started.case.hypothetical).toBe(true);
      expect(started.case.commit.rows.some((r) => r.id === "overall")).toBe(true);

      const opened = await client.postRunEvents(started.run_id, {
        case_id: started.case.id,
        expected_seq: started.last_seq,
        request_id: `open-${pid}`,
        actions: [{ type: "case_open" }, { type: "breakdown_open" }],
      });
      expect(opened.last_seq).toBeGreaterThan(started.last_seq);
      expect(opened.rejected).toEqual([]);
      expect(opened.hint).toBeNull();
      expect(opened.main_deadline_at).toBeNull();

      const run = await client.getRun(started.run_id);
      const commit = solveTokens(srv.ctx, run.case);
      const resp = await client.postRunResponse(run.run_id, {
        case_id: run.case.id,
        expected_seq: opened.last_seq,
        request_id: `resp-${pid}`,
        commit,
      });
      expect(resp.outcome).toBe("accepted");
      expect(resp.stars).toEqual({ right_call: true, on_your_own: true, looked_first: true });
      expect(resp.correction).not.toBeNull();
      expect(resp.corrections).toBeNull();
      expect(resp.next_case_id).toBeNull();
    }

    // 4. Restart SQLite from disk, clear cookies, resume with resume_code, finish L2-1 build!
    const resumeCode = gs.resume_code!;
    await srv.close();
    const srv2 = await start({ dbPath, seed: 77 });
    const bridge2 = installFetchBridge(srv2.baseUrl);
    bridge2.resetCookies();
    const client2: ApiClient = createLiveClient();

    const resumed = await client2.createGameSession({ action: "resume", resume_code: resumeCode });
    expect(resumed.player_id).toBe(gs.player_id);
    expect(resumed.mode).toBe("coded");
    expect(resumed.resume_code).toBeNull();

    const map2 = await client2.gameMap();
    expect(map2.levels.find((l) => l.level_id === "L2")!.puzzles[0]!.locked).toBe(false);

    const l2Start = await client2.startRun({ puzzle_id: "L2-1", request_id: "l2-1-go" });
    expect(l2Start.case.interactive).toBe(true);
    expect(l2Start.case.objective).toBeTruthy();
    const kaseL2 = srv2.ctx.content.cases.get(l2Start.case.id)!;
    const moves = bfsSwaps(srv2.ctx, kaseL2);
    const l2Ev = await client2.postRunEvents(l2Start.run_id, {
      case_id: l2Start.case.id,
      expected_seq: l2Start.last_seq,
      request_id: "l2-1-moves",
      actions: [{ type: "case_open" }, ...moves],
    });
    expect(l2Ev.rejected).toEqual([]);
    const l2Resp = await client2.postRunResponse(l2Start.run_id, {
      case_id: l2Start.case.id,
      expected_seq: l2Ev.last_seq,
      request_id: "l2-1-resp",
      commit: solveTokens(srv2.ctx, l2Start.case),
    });
    expect(l2Resp.outcome).toBe("accepted");
    expect(l2Resp.correction).not.toBeNull();
    expect(l2Resp.stars).toEqual({ right_call: true, on_your_own: true, looked_first: true });

    // 5. judge_demo anonymous preview via live client
    bridge.resetCookies();
    bridge2.resetCookies();
    const jd = await client2.createGameSession({ action: "judge_demo" });
    expect(jd.mode).toBe("judge_demo");
    expect(jd.resume_code).toBeNull();

    const jdMap = await client2.gameMap();
    expect(jdMap.progress_source).toBe("client");
    expect(jdMap.levels[0]!.puzzles[0]!.locked).toBeNull();

    await expect(client2.startRun({ puzzle_id: "L1-1", request_id: "jd-no" })).rejects.toMatchObject({ status: 403 });
    const jdRun = await client2.startRun({ puzzle_id: "L2-1", request_id: "jd-ok", mode: "judge_demo" });
    const jdEv = await client2.postRunEvents(jdRun.run_id, {
      case_id: jdRun.case.id,
      expected_seq: jdRun.last_seq,
      request_id: "jd-mv",
      actions: [{ type: "case_open" }, ...moves],
    });
    const jdResp = await client2.postRunResponse(jdRun.run_id, {
      case_id: jdRun.case.id,
      expected_seq: jdEv.last_seq,
      request_id: "jd-resp",
      commit: solveTokens(srv2.ctx, jdRun.case),
    });
    expect(jdResp.outcome).toBe("accepted");
    expect(jdResp.stars).toBeNull();
    expect(jdResp.correction).not.toBeNull();
  });

  it("drives full study path (10 core + waiting + 48h + 3 delayed + complete) via createLiveClient()", async () => {
    const srv = await start({ invites: ["LIVE-STUDY-1"], seed: 5 });
    installFetchBridge(srv.baseUrl);
    const client: ApiClient = createLiveClient();

    const session = await client.createStudySession({
      participant_code: "LIVE-STUDY-1",
      consent_version: CONSENT_VERSION,
      consent_accepted: true,
    });
    expect(session.session_id).toBeTruthy();

    let acceptedCount = 0;
    let delayedUnlocked = false;
    for (let guard = 0; guard < 20; guard += 1) {
      const next = await client.studyNext(session.session_id);
      if (next.status === "complete") {
        expect(next.phase).toBeNull();
        expect(next.case_id).toBeNull();
        expect(next.terminal_reason).toBeNull();
        break;
      }
      if (next.status === "waiting") {
        expect(next.available_at).toBeTruthy();
        expect(delayedUnlocked).toBe(false);
        srv.nowRef.value = Date.parse(next.available_at!);
        delayedUnlocked = true;
        continue;
      }
      expect(next.status).toBe("active");
      const phase = next.phase!;
      const caseId = next.case_id!;

      const opened = await client.postStudyEvents(session.session_id, {
        phase,
        case_id: caseId,
        expected_seq: next.last_seq,
        request_id: `st-open-${guard}`,
        actions: [{ type: "case_open" }],
      });
      const view = await client.getCase(session.session_id, caseId);
      expect(view.id).toBe(caseId);
      expect(view.hypothetical).toBe(true);
      expect(view.commit.headlineOptions).toHaveLength(4);
      expect(view.commit.evidenceOptions).toHaveLength(4);

      let seq = opened.last_seq;
      if (view.kind === "test") {
        // N1 preserved on live contract: group rows withheld before breakdown_open
        expect(Object.keys(opened.state.A)).toEqual(["overall"]);
        expect(Object.keys(view.table.A)).toEqual(["overall"]);
        const bd = await client.postStudyEvents(session.session_id, {
          phase,
          case_id: caseId,
          expected_seq: seq,
          request_id: `st-bd-${guard}`,
          actions: [{ type: "breakdown_open" }],
        });
        expect(Object.keys(bd.state.A).length).toBeGreaterThan(1);
        seq = bd.last_seq;
      } else if (view.kind === "build" && view.interactive) {
        const kase = srv.ctx.content.cases.get(caseId)!;
        const mv = await client.postStudyEvents(session.session_id, {
          phase,
          case_id: caseId,
          expected_seq: seq,
          request_id: `st-mv-${guard}`,
          actions: bfsSwaps(srv.ctx, kase),
        });
        seq = mv.last_seq;
      }

      const resp = await client.postStudyResponse(session.session_id, {
        phase,
        case_id: caseId,
        expected_seq: seq,
        request_id: `st-rp-${guard}`,
        commit: solveTokens(srv.ctx, view),
      });
      expect(resp.outcome).toBe("accepted");
      expect(resp.stars).toBeNull();
      // F-11: outcomeNouns projected cleanly on public story view
      expect(view.story.outcomeNouns?.pass).toBeTruthy();
      expect(view.story.outcomeNouns?.fail).toBeTruthy();
      // F-02: main_deadline_at is ONLY returned while on main-coaching (null on transfers/pre/post/delayed)
      if (phase === "practice" && caseId === "main-coaching") {
        expect(opened.main_deadline_at).toBeTruthy();
        expect(resp.correction).not.toBeNull();
        expect(resp.correction!.explanation.length).toBeGreaterThan(20);
      } else {
        expect(next.main_deadline_at).toBeNull();
        expect(opened.main_deadline_at).toBeNull();
        expect(resp.correction).toBeNull();
        if (phase === "practice") {
          // F-06: guided transfers return non-empty plain-language explanation after filing
          expect(resp.message.length).toBeGreaterThan(20);
          expect(resp.message).not.toBe("Filed.");
        } else {
          // F-06: test cases NEVER expose explanation or key words
          expect(resp.message).toBe("Filed. This test does not show a score or a solution.");
        }
      }
      acceptedCount += 1;
    }
    expect(delayedUnlocked).toBe(true);
    expect(acceptedCount).toBe(13);

    // F-06 content guard: all 15 game cases have explanation; all 9 test cases do NOT
    const allCases = [...srv.ctx.content.cases.values()];
    expect(allCases).toHaveLength(24);
    for (const c of allCases) {
      if (c.kind === "test") {
        expect(c.analysis?.explanation, `test case ${c.id} must not have explanation`).toBeUndefined();
      } else {
        expect(c.analysis?.explanation?.trim().length, `game case ${c.id} missing explanation`).toBeGreaterThan(20);
      }
    }
  });
});
