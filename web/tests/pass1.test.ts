import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import * as entry from "../src/index";
import { cmpRate } from "../src/fraction";
import { createMockWorld, type MockWorld } from "../src/mock/world";
import { getPrivateCase, HINTS, type PrivateCase } from "../src/mock/catalog";
import { goalMet } from "../src/mock/grade";
import { headlineLabel, LIMITATIONS } from "../src/options";
import { selectSeat, selectionOnKey } from "../src/selection";
import { applyMove, cloneCells, programTotals } from "../src/table";
import { ApiError, type ApiClient, type Cells, type CommitBody, type PublicCaseView } from "../src/types";
import { App, initialStage } from "../src/ui/App";
import { WORKED_STEPS } from "../src/ui/copy";
import { Desk } from "../src/ui/Desk";
import { demoSave, memoryStore, presentMap } from "../src/ui/demoStore";
import { draftToCommit, EMPTY_DRAFT, filingRequestId, submissionFor } from "../src/ui/draft";
import { Home } from "../src/ui/Home";
import { ConsentForm, IncompletePanel } from "../src/ui/panels";
import { Shell } from "../src/ui/Shell";
import { showsStars } from "../src/ui/surfaces";
import { emptyStars } from "../src/unlock";
import { demoStorageKey } from "../src/version";

const WINS: Record<string, { a: number[]; b: number[] }> = {
  "main-coaching": { a: [8, 25], b: [31, 6] },
  "l2-2-clinics": { a: [17, 46], b: [66, 11] },
  "l2-3-bootcamps": { a: [14, 31], b: [41, 10] },
  "l3-1-schools": { a: [9, 19, 22], b: [53, 18, 3] },
  "l3-2-tutors": { a: [10, 12, 14], b: [38, 11, 3] },
  "l3-3-hospitals": { a: [19, 20, 11], b: [47, 19, 4] },
};

function mustCase(id: string): PrivateCase {
  const spec = getPrivateCase(id);
  if (!spec) throw new Error(id);
  return spec;
}

function keyOf(spec: PrivateCase, cells: Cells): string {
  return spec.levels.map((level) => `${cells.A[level.id]?.passes ?? "x"},${cells.B[level.id]?.passes ?? "x"}`).join("|");
}

function cellsWith(spec: PrivateCase, passesA: readonly number[], passesB: readonly number[]): Cells {
  const cells = cloneCells(spec.start);
  spec.levels.forEach((level, index) => {
    const left = cells.A[level.id];
    const right = cells.B[level.id];
    const a = passesA[index];
    const b = passesB[index];
    if (!left || !right || a === undefined || b === undefined) throw new Error(spec.id);
    left.passes = a;
    right.passes = b;
  });
  return cells;
}

function pathTo(spec: PrivateCase, target: Cells): { program: "A" | "B"; passFrom: string; passTo: string }[] {
  const goal = keyOf(spec, target);
  const ids = spec.levels.map((level) => level.id);
  const seen = new Set([keyOf(spec, spec.start)]);
  const queue: { cells: Cells; moves: { program: "A" | "B"; passFrom: string; passTo: string }[] }[] = [
    { cells: cloneCells(spec.start), moves: [] },
  ];
  while (queue.length > 0) {
    const item = queue.shift();
    if (!item) break;
    if (keyOf(spec, item.cells) === goal) return item.moves;
    if (item.moves.length >= 8) continue;
    for (const program of ["A", "B"] as const) {
      for (const passFrom of ids) {
        for (const passTo of ids) {
          if (passFrom === passTo) continue;
          const moved = applyMove(item.cells, { program, passFrom, passTo });
          if (!moved.ok) continue;
          const stamp = keyOf(spec, moved.cells);
          if (seen.has(stamp)) continue;
          seen.add(stamp);
          queue.push({ cells: moved.cells, moves: [...item.moves, { program, passFrom, passTo }] });
        }
      }
    }
  }
  throw new Error(`no path for ${spec.id}`);
}

function enumerate(spec: PrivateCase): { states: number; wins: number; best: number | null; keys: string[] } {
  const ids = spec.levels.map((level) => level.id);
  const seen = new Set<string>();
  const queue: { cells: Cells; dist: number }[] = [{ cells: cloneCells(spec.start), dist: 0 }];
  seen.add(keyOf(spec, spec.start));
  const baseA = programTotals(spec.start, "A");
  const baseB = programTotals(spec.start, "B");
  let wins = 0;
  let best: number | null = null;
  const keys: string[] = [];
  for (let index = 0; index < queue.length; index += 1) {
    const item = queue[index];
    if (!item) break;
    if (goalMet(spec, item.cells)) {
      wins += 1;
      keys.push(keyOf(spec, item.cells));
      if (best === null || item.dist < best) best = item.dist;
    }
    for (const program of ["A", "B"] as const) {
      for (const passFrom of ids) {
        for (const passTo of ids) {
          if (passFrom === passTo) continue;
          const moved = applyMove(item.cells, { program, passFrom, passTo });
          if (!moved.ok) continue;
          const stamp = keyOf(spec, moved.cells);
          if (seen.has(stamp)) continue;
          const nextA = programTotals(moved.cells, "A");
          const nextB = programTotals(moved.cells, "B");
          if (nextA.passes !== baseA.passes || nextA.size !== baseA.size || nextB.passes !== baseB.passes || nextB.size !== baseB.size) {
            throw new Error("totals changed");
          }
          seen.add(stamp);
          queue.push({ cells: moved.cells, dist: item.dist + 1 });
        }
      }
    }
  }
  return { states: seen.size, wins, best, keys };
}

let requestSerial = 0;
function rid(): string {
  requestSerial += 1;
  return `req-${requestSerial}`;
}

function rawStudy(world: MockWorld, code: string): { cookie: string; sessionId: string; condition: string; formOrder: string } {
  const packet = world.request("POST", "/api/sessions", {
    participant_code: code,
    consent_version: "v0.4",
    consent_accepted: true,
  }, null);
  if (packet.status !== 200 || !packet.setCookie) throw new Error(`enroll ${packet.status}`);
  const body = packet.body as { session_id: string; condition: string; form_order: string };
  return {
    cookie: `tth_study=${packet.setCookie.value}`,
    sessionId: body.session_id,
    condition: body.condition,
    formOrder: body.form_order,
  };
}

function anyCommit(view: PublicCaseView): CommitBody {
  const headline = view.commit.headlineOptions[0]?.token;
  const limitation = view.commit.evidenceOptions[0]?.token;
  if (!headline || !limitation) throw new Error("missing tokens");
  return { comparison: "overall", numbers: ["A.overall", "B.overall"], headline, limitation };
}

describe("fractions, moves, and build space", () => {
  it("compares rates by cross-multiplication", () => {
    expect(cmpRate(1, 3, 2, 6)).toBe(0);
    expect(cmpRate(1, 6, 1, 3)).toBe(-1);
    expect(cmpRate(9, 10, 31, 40)).toBe(1);
    expect(cmpRate(24, 40, 6, 10)).toBe(0);
    expect(cmpRate(1000000000000001, 1000000000000000, 1, 1)).toBe(1);
  });

  it("keeps program totals when a pass moves", () => {
    const spec = mustCase("main-coaching");
    const beforeA = programTotals(spec.start, "A");
    const moved = applyMove(spec.start, { program: "A", passFrom: "fnd", passTo: "adv" });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    expect(programTotals(moved.cells, "A")).toEqual(beforeA);
    expect(moved.cells.A.adv?.passes).toBe(8);
    expect(moved.cells.A.fnd?.passes).toBe(25);
  });

  it("counts the main desk and rejects the weak-tier tie", () => {
    const spec = mustCase("main-coaching");
    const space = enumerate(spec);
    expect(space.states).toBe(121);
    expect(space.wins).toBe(11);
    expect(space.best).toBe(2);
    expect(space.keys.map((stamp) => stamp.split("|")[0]).sort()).toEqual([
      "10,32", "10,33", "10,34", "10,35", "10,36", "10,37",
      "8,31", "9,32", "9,33", "9,34", "9,35",
    ].sort());
    expect(goalMet(spec, cellsWith(spec, [9, 24], [31, 6]))).toBe(false);
    expect(goalMet(spec, cellsWith(spec, [8, 25], [31, 6]))).toBe(true);
    expect(goalMet(spec, spec.start)).toBe(false);
  });

  it("matches the other build puzzles", () => {
    expect(enumerate(mustCase("l2-2-clinics"))).toMatchObject({ states: 441, wins: 28, best: 4 });
    expect(enumerate(mustCase("l2-3-bootcamps"))).toMatchObject({ states: 441, wins: 46, best: 4 });
    for (const [id, target] of Object.entries(WINS)) {
      const spec = mustCase(id);
      const cells = cellsWith(spec, target.a, target.b);
      expect(goalMet(spec, cells)).toBe(true);
      expect(pathTo(spec, cells).length).toBe(spec.minSwaps);
    }
  });
});

describe("mock study contract", () => {
  it("creates no row when consent is declined", async () => {
    const world = createMockWorld();
    await expect(world.client.createStudySession({
      participant_code: "pilot-invite-01",
      consent_version: "v0.4",
      consent_accepted: false,
    })).rejects.toMatchObject({ status: 400, code: "consent_required" });
    expect(world.studyCount()).toBe(0);
  });

  it("assigns each block a permutation of the four cells", () => {
    const world = createMockWorld();
    const read = (from: number) => {
      const seen = new Set<string>();
      for (let index = from; index < from + 4; index += 1) {
        const code = `pilot-invite-${String(index).padStart(2, "0")}`;
        const session = rawStudy(world, code);
        seen.add(`${session.condition}:${session.formOrder}`);
      }
      return seen;
    };
    const expected = new Set(["editor:A_B", "editor:B_A", "worked_example:A_B", "worked_example:B_A"]);
    expect(read(1)).toEqual(expected);
    expect(read(5)).toEqual(expected);
    const again = rawStudy(world, "pilot-invite-01");
    expect(world.studyCount()).toBe(8);
    expect(again.sessionId.length).toBeGreaterThan(0);
  });

  it("hides keys, keeps tokens opaque, and separates the two arms", () => {
    const world = createMockWorld();
    const sessions = ["pilot-invite-01", "pilot-invite-02", "pilot-invite-03", "pilot-invite-04"].map((code) => rawStudy(world, code));
    const editor = sessions.find((session) => session.condition === "editor");
    const worked = sessions.find((session) => session.condition === "worked_example");
    if (!editor || !worked) throw new Error("missing arm");
    const reach = (session: { cookie: string; sessionId: string }) => {
      for (let guard = 0; guard < 6; guard += 1) {
        const next = world.request("GET", `/api/sessions/${session.sessionId}/next`, null, session.cookie);
        const body = next.body as { status: string; phase: string; case_id: string; last_seq: number };
        if (body.case_id === "main-coaching") return body;
        const blocked = world.request("GET", `/api/cases/${body.case_id}`, null, session.cookie);
        expect(blocked.status).toBe(403);
        const opened = world.request("POST", "/api/events", {
          phase: body.phase,
          case_id: body.case_id,
          expected_seq: body.last_seq,
          request_id: rid(),
          actions: [{ type: "case_open" }],
        }, session.cookie);
        expect(opened.status).toBe(200);
        const view = world.request("GET", `/api/cases/${body.case_id}`, null, session.cookie).body as PublicCaseView;
        const filed = world.request("POST", "/api/responses", {
          phase: body.phase,
          case_id: body.case_id,
          expected_seq: (opened.body as { last_seq: number }).last_seq,
          request_id: rid(),
          commit: anyCommit(view),
        }, session.cookie);
        expect(filed.status).toBe(200);
        const receipt = filed.body as { correction: null; stars: null };
        expect(receipt.correction).toBeNull();
        expect(receipt.stars).toBeNull();
        expect(JSON.stringify(filed.body)).not.toContain("PRIVATE");
        expect(JSON.stringify(filed.body)).not.toContain("item_scores");
      }
      throw new Error("main not reached");
    };
    const editorMain = reach(editor);
    const workedMain = reach(worked);
    const editorOpened = world.request("POST", "/api/events", {
      phase: editorMain.phase,
      case_id: editorMain.case_id,
      expected_seq: editorMain.last_seq,
      request_id: rid(),
      actions: [{ type: "case_open" }],
    }, editor.cookie);
    const editorAgain = world.request("POST", "/api/events", {
      phase: editorMain.phase,
      case_id: editorMain.case_id,
      expected_seq: (editorOpened.body as { last_seq: number }).last_seq,
      request_id: rid(),
      actions: [{ type: "case_open" }],
    }, editor.cookie);
    expect((editorOpened.body as { main_deadline_at: string }).main_deadline_at).toBe(
      (editorAgain.body as { main_deadline_at: string }).main_deadline_at,
    );
    const editorView = world.request("GET", `/api/cases/main-coaching`, null, editor.cookie).body as PublicCaseView;
    const workedOpened = world.request("POST", "/api/events", {
      phase: workedMain.phase,
      case_id: workedMain.case_id,
      expected_seq: workedMain.last_seq,
      request_id: rid(),
      actions: [{ type: "case_open" }],
    }, worked.cookie);
    expect(workedOpened.status).toBe(200);
    const workedView = world.request("GET", `/api/cases/main-coaching`, null, worked.cookie).body as PublicCaseView;
    const editorJson = JSON.stringify(editorView);
    for (const secret of ["minSwaps", "answerKey", "PRIVATE", "explanation", "solutions", "\"passes\":9", "\"passes\":24", "\"passes\":32", "\"passes\":5"]) {
      expect(editorJson).not.toContain(secret);
    }
    expect(editorView.controlEnd).toBeNull();
    expect(editorView.interactive).toBe(true);
    expect(editorView.hintsEnabled).toBe(false);
    expect(editorView.table.A.adv).toEqual({ passes: 7, size: 10 });
    expect(editorView.table.A.fnd).toEqual({ passes: 26, size: 40 });
    expect(workedView.controlEnd?.A.adv).toEqual({ passes: 9, size: 10 });
    expect(workedView.controlEnd?.A.fnd).toEqual({ passes: 24, size: 40 });
    expect(workedView.interactive).toBe(false);
    expect(workedView.hintsEnabled).toBe(false);
    for (const option of editorView.commit.headlineOptions) {
      expect(option.token).not.toMatch(/^[0-3]$/);
      expect(/\d/.test(option.label)).toBe(false);
      expect(option.label.length).toBe(32 + editorView.commit.metric.length);
    }
    const hinted = world.request("POST", "/api/events", {
      phase: editorMain.phase,
      case_id: "main-coaching",
      expected_seq: (editorAgain.body as { last_seq: number }).last_seq,
      request_id: rid(),
      actions: [{ type: "hint_request" }],
    }, editor.cookie);
    expect(hinted.status).toBe(400);
    const illegal = world.request("POST", "/api/events", {
      phase: editorMain.phase,
      case_id: "main-coaching",
      expected_seq: (editorAgain.body as { last_seq: number }).last_seq,
      request_id: rid(),
      actions: [{ type: "move", program: "A", passFrom: "missing", passTo: "adv" }],
    }, editor.cookie);
    expect(illegal.status).toBe(200);
    expect((illegal.body as { rejected: { reason: string }[] }).rejected[0]?.reason).toBe("unknown_level");
    expect((illegal.body as { state: Cells }).state.A.adv?.passes).toBe(7);
  });

  it("retries an accepted filing after the deadline and rejects a new late filing", () => {
    const world = createMockWorld();
    const sessions = [1, 2, 3, 4].map((index) => rawStudy(world, `pilot-invite-${String(index).padStart(2, "0")}`));
    const worked = sessions.find((session) => session.condition === "worked_example");
    const editor = sessions.find((session) => session.condition === "editor");
    if (!worked || !editor) throw new Error("missing arm");
    const walk = (session: { cookie: string; sessionId: string }, stopAt: string) => {
      for (let guard = 0; guard < 8; guard += 1) {
        const next = world.request("GET", `/api/sessions/${session.sessionId}/next`, null, session.cookie);
        const body = next.body as { phase: string; case_id: string; last_seq: number };
        if (body.case_id === stopAt) return body;
        const opened = world.request("POST", "/api/events", {
          phase: body.phase, case_id: body.case_id, expected_seq: body.last_seq, request_id: rid(), actions: [{ type: "case_open" }],
        }, session.cookie);
        const view = world.request("GET", `/api/cases/${body.case_id}`, null, session.cookie).body as PublicCaseView;
        world.request("POST", "/api/responses", {
          phase: body.phase,
          case_id: body.case_id,
          expected_seq: (opened.body as { last_seq: number }).last_seq,
          request_id: rid(),
          commit: anyCommit(view),
        }, session.cookie);
      }
      throw new Error(stopAt);
    };
    const atMain = walk(worked, "main-coaching");
    const opened = world.request("POST", "/api/events", {
      phase: atMain.phase, case_id: atMain.case_id, expected_seq: atMain.last_seq, request_id: rid(), actions: [{ type: "case_open" }],
    }, worked.cookie);
    const view = world.request("GET", "/api/cases/main-coaching", null, worked.cookie).body as PublicCaseView;
    const filing = {
      phase: atMain.phase,
      case_id: "main-coaching",
      expected_seq: (opened.body as { last_seq: number }).last_seq,
      request_id: rid(),
      commit: anyCommit(view),
    };
    const accepted = world.request("POST", "/api/responses", filing, worked.cookie);
    expect((accepted.body as { outcome: string }).outcome).toBe("accepted");
    world.advance(600_000);
    const replay = world.request("POST", "/api/responses", filing, worked.cookie);
    expect(replay.status).toBe(accepted.status);
    expect(replay.body).toEqual(accepted.body);
    const lateMain = walk(editor, "main-coaching");
    world.request("POST", "/api/events", {
      phase: lateMain.phase, case_id: lateMain.case_id, expected_seq: lateMain.last_seq, request_id: rid(), actions: [{ type: "case_open" }],
    }, editor.cookie);
    world.advance(600_000);
    const lateBody = {
      phase: lateMain.phase,
      case_id: "main-coaching",
      expected_seq: lateMain.last_seq + 1,
      request_id: rid(),
      commit: anyCommit(view),
    };
    const late = world.request("POST", "/api/responses", lateBody, editor.cookie);
    expect(late.status).toBe(409);
    expect(JSON.stringify(late.body)).not.toContain("score");
    expect(JSON.stringify(late.body)).not.toContain("PRIVATE");
    const lateRetry = world.request("POST", "/api/responses", lateBody, editor.cookie);
    expect(lateRetry.body).toEqual(late.body);
    const after = world.request("GET", `/api/sessions/${editor.sessionId}/next`, null, editor.cookie).body as { status: string; terminal_reason: string };
    expect(after.status).toBe("incomplete");
    expect(after.terminal_reason).toBe("main_timeout");
  });

  it("gives both arms the same transfer explanation and withholds test solutions", () => {
    const world = createMockWorld();
    const sessions = [1, 2, 3, 4].map((index) => rawStudy(world, `pilot-invite-${String(index).padStart(2, "0")}`));
    const explanations: string[] = [];
    for (const session of sessions.filter((item) => item.formOrder === "A_B").slice(0, 2)) {
      let seenT1 = false;
      for (let guard = 0; guard < 8 && !seenT1; guard += 1) {
        const next = world.request("GET", `/api/sessions/${session.sessionId}/next`, null, session.cookie);
        const body = next.body as { phase: string; case_id: string; last_seq: number };
        const opened = world.request("POST", "/api/events", {
          phase: body.phase, case_id: body.case_id, expected_seq: body.last_seq, request_id: rid(), actions: [{ type: "case_open" }],
        }, session.cookie);
        const seq = (opened.body as { last_seq: number }).last_seq;
        const view = world.request("GET", `/api/cases/${body.case_id}`, null, session.cookie).body as PublicCaseView;
        let commit = anyCommit(view);
        if (body.case_id === "main-coaching" && session.condition === "editor") {
          let stateSeq = seq;
          const spec = mustCase("main-coaching");
          for (const move of pathTo(spec, cellsWith(spec, WINS["main-coaching"]!.a, WINS["main-coaching"]!.b))) {
            const step = world.request("POST", "/api/events", {
              phase: body.phase,
              case_id: body.case_id,
              expected_seq: stateSeq,
              request_id: rid(),
              actions: [{ type: "move", ...move }],
            }, session.cookie);
            stateSeq = (step.body as { last_seq: number }).last_seq;
          }
          commit = { ...commit };
          const filed = world.request("POST", "/api/responses", {
            phase: body.phase, case_id: body.case_id, expected_seq: stateSeq, request_id: rid(), commit,
          }, session.cookie);
          expect((filed.body as { outcome: string }).outcome).toBe("accepted");
          continue;
        }
        const filed = world.request("POST", "/api/responses", {
          phase: body.phase, case_id: body.case_id, expected_seq: seq, request_id: rid(), commit,
        }, session.cookie);
        const receipt = filed.body as { outcome: string; correction: { explanation: string } | null };
        expect(receipt.outcome).toBe("accepted");
        if (body.case_id === "t1-hospitals" && receipt.correction) {
          explanations.push(receipt.correction.explanation);
          seenT1 = true;
        }
      }
    }
    expect(explanations).toHaveLength(2);
    expect(explanations[0]).toBe(explanations[1]);
    expect(explanations[0]).not.toContain("PRIVATE");
  });
});

describe("mock game contract", () => {
  async function finishTransfer(client: ApiClient, puzzleId: string): Promise<void> {
    const run = await client.startRun({ puzzle_id: puzzleId, request_id: rid() });
    let seq = run.last_seq;
    let caseId = run.case.id;
    let view = run.case;
    for (let guard = 0; guard < 4; guard += 1) {
      const opened = await client.postRunEvents(run.run_id, {
        case_id: caseId, expected_seq: seq, request_id: rid(), actions: [{ type: "case_open" }],
      });
      const filed = await client.postRunResponse(run.run_id, {
        case_id: caseId, expected_seq: opened.last_seq, request_id: rid(), commit: anyCommit(view),
      });
      if (!filed.next_case_id) return;
      seq = filed.last_seq;
      caseId = filed.next_case_id;
      view = (await client.getRun(run.run_id)).case;
    }
  }

  async function finishBuild(client: ApiClient, puzzleId: string, caseId: string): Promise<{ stars: { right_call: boolean } | null }> {
    const spec = mustCase(caseId);
    const target = WINS[caseId];
    if (!target) throw new Error(caseId);
    const run = await client.startRun({ puzzle_id: puzzleId, request_id: rid() });
    let seq = (await client.postRunEvents(run.run_id, {
      case_id: caseId, expected_seq: run.last_seq, request_id: rid(), actions: [{ type: "case_open" }],
    })).last_seq;
    for (const move of pathTo(spec, cellsWith(spec, target.a, target.b))) {
      seq = (await client.postRunEvents(run.run_id, {
        case_id: caseId, expected_seq: seq, request_id: rid(), actions: [{ type: "move", ...move }],
      })).last_seq;
    }
    const filed = await client.postRunResponse(run.run_id, {
      case_id: caseId, expected_seq: seq, request_id: rid(), commit: anyCommit(run.case),
    });
    return { stars: filed.stars };
  }

  it("keeps judge stars empty and coded stars stable", async () => {
    const world = createMockWorld();
    const client = world.client;
    const judge = await client.createGameSession({ action: "judge_demo" });
    await expect(client.startRun({ puzzle_id: "L1-1", request_id: rid(), mode: "judge_demo" })).rejects.toMatchObject({ status: 403 });
    const preview = await client.startRun({ puzzle_id: "L2-1", request_id: rid(), mode: "judge_demo" });
    expect(preview.case.hintsEnabled).toBe(true);
    let seq = (await client.postRunEvents(preview.run_id, {
      case_id: "main-coaching", expected_seq: preview.last_seq, request_id: rid(), actions: [{ type: "case_open" }],
    })).last_seq;
    const spec = mustCase("main-coaching");
    for (const move of pathTo(spec, cellsWith(spec, [8, 25], [31, 6]))) {
      seq = (await client.postRunEvents(preview.run_id, {
        case_id: "main-coaching", expected_seq: seq, request_id: rid(), actions: [{ type: "move", ...move }],
      })).last_seq;
    }
    const judged = await client.postRunResponse(preview.run_id, {
      case_id: "main-coaching", expected_seq: seq, request_id: rid(), commit: anyCommit(preview.case),
    });
    expect(judged.stars).toBeNull();
    expect(world.codedStars(judge.player_id)).toBeNull();
    const hint = await client.postRunEvents(preview.run_id, {
      case_id: "main-coaching", expected_seq: judged.last_seq, request_id: rid(), actions: [{ type: "hint_request" }],
    }).catch((error: unknown) => error);
    expect(hint).toBeInstanceOf(ApiError);

    const coded = await client.createGameSession({ action: "start" });
    expect(coded.resume_code).toHaveLength(18);
    await expect(client.startRun({ puzzle_id: "L2-1", request_id: rid() })).rejects.toMatchObject({ status: 403 });
    await finishTransfer(client, "L1-1");
    await finishTransfer(client, "L1-2");
    await finishTransfer(client, "L1-3");
    const main = await client.startRun({ puzzle_id: "L2-1", request_id: rid() });
    seq = (await client.postRunEvents(main.run_id, {
      case_id: "main-coaching", expected_seq: main.last_seq, request_id: rid(), actions: [{ type: "case_open" }],
    })).last_seq;
    const asked = await client.postRunEvents(main.run_id, {
      case_id: "main-coaching", expected_seq: seq, request_id: rid(), actions: [{ type: "hint_request" }],
    });
    expect(asked.hint?.text).toBe(HINTS[0]?.text);
    seq = asked.last_seq;
    for (let lap = 0; lap < 2; lap += 1) {
      seq = (await client.postRunEvents(main.run_id, {
        case_id: "main-coaching", expected_seq: seq, request_id: rid(),
        actions: [{ type: "move", program: "A", passFrom: "adv", passTo: "fnd" }],
      })).last_seq;
      seq = (await client.postRunEvents(main.run_id, {
        case_id: "main-coaching", expected_seq: seq, request_id: rid(),
        actions: [{ type: "move", program: "A", passFrom: "fnd", passTo: "adv" }],
      })).last_seq;
    }
    for (const move of pathTo(spec, cellsWith(spec, [8, 25], [31, 6]))) {
      seq = (await client.postRunEvents(main.run_id, {
        case_id: "main-coaching", expected_seq: seq, request_id: rid(), actions: [{ type: "move", ...move }],
      })).last_seq;
    }
    const weak = await client.postRunResponse(main.run_id, {
      case_id: "main-coaching",
      expected_seq: seq,
      request_id: rid(),
      commit: {
        comparison: "overall",
        numbers: ["A.adv", "B.adv"],
        headline: main.case.commit.headlineOptions[0]?.token ?? "",
        limitation: main.case.commit.evidenceOptions[0]?.token ?? "",
      },
    });
    expect(weak.stars).toEqual({ right_call: false, on_your_own: false, looked_first: false });
    await finishBuild(client, "L2-2", "l2-2-clinics");
    await finishBuild(client, "L2-3", "l2-3-bootcamps");
    const levelThree = await client.startRun({ puzzle_id: "L3-1", request_id: rid() });
    expect(levelThree.puzzle_id).toBe("L3-1");
    const replay = await client.startRun({ puzzle_id: "L2-1", request_id: rid() });
    seq = (await client.postRunEvents(replay.run_id, {
      case_id: "main-coaching", expected_seq: replay.last_seq, request_id: rid(), actions: [{ type: "case_open" }],
    })).last_seq;
    for (const move of pathTo(spec, cellsWith(spec, [8, 25], [31, 6]))) {
      seq = (await client.postRunEvents(replay.run_id, {
        case_id: "main-coaching", expected_seq: seq, request_id: rid(), actions: [{ type: "move", ...move }],
      })).last_seq;
    }
    const again = await client.postRunResponse(replay.run_id, {
      case_id: "main-coaching", expected_seq: seq, request_id: rid(), commit: anyCommit(replay.case),
    });
    expect(again.stars).toEqual(weak.stars);
  });

  it("holds front-page corrections until the third story", async () => {
    const client = createMockWorld().client;
    await client.createGameSession({ action: "start" });
    for (const [puzzle, caseId] of [
      ["L1-1", ""], ["L1-2", ""], ["L1-3", ""],
      ["L2-1", "main-coaching"], ["L2-2", "l2-2-clinics"], ["L2-3", "l2-3-bootcamps"],
      ["L3-1", "l3-1-schools"], ["L3-2", "l3-2-tutors"], ["L3-3", "l3-3-hospitals"],
    ] as const) {
      if (caseId) await finishBuild(client, puzzle, caseId);
      else await finishTransfer(client, puzzle);
    }
    await finishTransfer(client, "L4-1");
    await finishTransfer(client, "L4-2");
    await finishTransfer(client, "L4-3");
    const front = await client.startRun({ puzzle_id: "L5", request_id: rid() });
    expect(front.case.hintsEnabled).toBe(false);
    expect(front.story_count).toBe(3);
    let seq = front.last_seq;
    let caseId = front.case.id;
    let view = front.case;
    const receipts = [];
    for (let story = 0; story < 3; story += 1) {
      const opened = await client.postRunEvents(front.run_id, {
        case_id: caseId, expected_seq: seq, request_id: rid(), actions: [{ type: "case_open" }],
      });
      const filed = await client.postRunResponse(front.run_id, {
        case_id: caseId, expected_seq: opened.last_seq, request_id: rid(), commit: anyCommit(view),
      });
      receipts.push(filed);
      if (!filed.next_case_id) break;
      seq = filed.last_seq;
      caseId = filed.next_case_id;
      view = (await client.getRun(front.run_id)).case;
      expect(view.hintsEnabled).toBe(false);
    }
    expect(receipts[0]?.correction).toBeNull();
    expect(receipts[0]?.corrections).toBeNull();
    expect(receipts[1]?.correction).toBeNull();
    expect(receipts[2]?.corrections).toHaveLength(3);
    expect(receipts[2]?.correction).toBeNull();
  });

  it("leaves demo progress on the client", async () => {
    const client = createMockWorld().client;
    await client.createGameSession({ action: "demo" });
    const map = await client.gameMap();
    expect(map.progress_source).toBe("client");
    expect(map.levels[0]?.puzzles[0]?.locked).toBeNull();
    expect(map.levels[0]?.puzzles[0]?.stars).toBeNull();
    const shown = presentMap(map, memoryStore());
    expect(shown.map.levels[0]?.puzzles[0]?.locked).toBe(false);
    expect(shown.map.levels[0]?.puzzles[0]?.complete).toBe(false);
    expect(shown.map.levels[1]?.puzzles[0]?.locked).toBe(true);
    const store = memoryStore();
    const earned = { right_call: true, on_your_own: true, looked_first: false };
    demoSave(store, "demo", "L1-1", earned, true);
    demoSave(store, "demo", "L1-1", emptyStars(), true);
    demoSave(store, "demo", "L2-1", earned, true);
    demoSave(store, "judge_demo", "L2-1", earned, true);
    demoSave(store, "coded", "L1-2", earned, true);
    demoSave(store, "demo", "L1-2", earned, false);
    expect(JSON.parse(store.getItem(demoStorageKey()) ?? "{}")).toEqual({ "L1-1": earned });
  });
});

describe("copy and screens", () => {
  it("keeps option text free of digits", () => {
    for (const metric of ["pass rate", "survival rate", "made free-throw total"]) {
      for (const index of [0, 1, 2, 3] as const) {
        const label = headlineLabel(index, metric);
        expect(label.length).toBe(32 + metric.length);
        expect(/\d/.test(label)).toBe(false);
      }
    }
    for (const line of LIMITATIONS) {
      expect(line.length).toBe(62);
      expect(/\d/.test(line)).toBe(false);
    }
    expect(WORKED_STEPS.join(" ").toLowerCase()).not.toContain("swap");
    expect(entry.CONTENT_VERSION).toBe("v0.4.2");
    expect("getPrivateCase" in entry).toBe(false);
  });

  it("reuses a filing id only for the same commit and sequence", () => {
    const commit = { comparison: "overall" as const, numbers: ["A.overall", "B.overall"] as [string, string], headline: "h", limitation: "e" };
    let n = 0;
    const next = () => `n-${n += 1}`;
    const first = submissionFor(null, commit, next);
    expect(submissionFor(first, commit, next).id).toBe(first.id);
    const filed = filingRequestId(null, commit, 3, next);
    expect(filingRequestId(filed, commit, 3, next).id).toBe(filed.id);
    expect(filingRequestId(filed, commit, 4, next).id).not.toBe(filed.id);
    expect(draftToCommit({ ...EMPTY_DRAFT, comparison: "by_level", rowId: "fnd", headline: "h", limitation: "e" })?.numbers).toEqual(["A.fnd", "B.fnd"]);
  });

  it("selects a pass and a failure from the keyboard", () => {
    expect(selectionOnKey("Enter")).toBe("activate");
    expect(selectionOnKey(" ")).toBe("activate");
    expect(selectionOnKey("Escape")).toBe("clear");
    const picked = selectSeat({ kind: "idle" }, { program: "A", levelId: "adv", kind: "pass" });
    const moved = selectSeat(picked.selection, { program: "A", levelId: "fnd", kind: "fail" });
    expect(moved.move).toEqual({ program: "A", passFrom: "adv", passTo: "fnd" });
    expect(moved.selection.kind).toBe("idle");
  });

  it("renders the four paths, a hidden goal, and a closed breakdown", () => {
    const home = renderToStaticMarkup(createElement(Shell, {
      page: "home",
      children: createElement(Home, { ready: false, onCoded: () => undefined, onDemo: () => undefined, onJudge: () => undefined }),
    }));
    expect(home).toContain("HYPOTHETICAL");
    expect(home).toContain("How to play");
    expect(home).not.toContain("BREAKING NEWS");
    expect(home).not.toContain("Pause ticker");
    expect(home).toContain("Play with a code");
    expect(home).toMatch(/<button[^>]*class="primary"[^>]*>Play /);
    expect(home).toContain("Quick try");
    expect(home.indexOf(">Play ")).toBeLessThan(home.indexOf("Quick try"));
    expect(home).not.toContain("Join the study");
    expect(initialStage("#study")).toEqual({ page: "consent", notice: null });
    expect(initialStage("")).toEqual({ page: "home" });
    expect(home).toContain("disabled");
    const app = renderToStaticMarkup(createElement(App, { client: null }));
    expect(app).toContain("data-hypothetical=\"true\"");
    expect(app).toContain("disabled");
    const study = renderToStaticMarkup(createElement(Shell, { page: "study", children: "Pre-test" }));
    expect(study).toContain("data-stars=\"no\"");
    expect(study).toContain("data-game-chrome=\"no\"");
    expect(study).not.toContain("Level map");
    expect(showsStars("judge-play")).toBe(false);
    expect(showsStars("game-play")).toBe(true);
    const incomplete = renderToStaticMarkup(createElement(IncompletePanel, {
      next: {
        status: "incomplete", phase: null, form_id: null, case_id: null, last_seq: 0,
        available_at: null, main_deadline_at: null, terminal_reason: "main_timeout", terminal_at: "2026-12-19T12:10:00.000Z",
      },
    }));
    expect(incomplete).toContain("main_timeout");
    expect(incomplete).not.toContain("9/10");
    expect(incomplete).not.toContain("24/40");
    const consent = renderToStaticMarkup(createElement(ConsentForm, {
      inviteHint: null, notice: null, onAccept: () => undefined, onDecline: () => undefined,
    }));
    expect(consent).toContain("Decline");
    expect(consent).not.toContain("pilot-invite-01");
    const cells: Cells = {
      A: { mild: { passes: 190, size: 200 }, severe: { passes: 30, size: 100 } },
      B: { mild: { passes: 270, size: 300 }, severe: { passes: 5, size: 20 } },
    };
    const view: PublicCaseView = {
      id: "t1-hospitals",
      kind: "transfer",
      hypothetical: true,
      story: { outlet: "County Health Watch", draftHeadline: "Draft", context: "Hypothetical." },
      programs: { A: "Hospital X", B: "Hospital Y" },
      levels: [{ id: "mild", label: "Mild" }, { id: "severe", label: "Severe" }],
      table: cells,
      start: null,
      controlEnd: null,
      objective: null,
      commit: {
        question: "Which hospital?",
        metric: "survival rate",
        metricKind: "rate",
        claimToEvaluate: "Claim to check: one patient.",
        headlineOptions: [{ token: "opa", label: "A had the higher survival rate when combined." }],
        evidenceOptions: [{ token: "ope", label: LIMITATIONS[0] }],
        rows: [{ id: "mild", label: "Mild" }, { id: "overall", label: "Combined" }],
      },
      last_seq: 1,
      interactive: false,
      hintsEnabled: false,
      breakdownStartsClosed: true,
    };
    const closed = renderToStaticMarkup(createElement(Desk, {
      view, cells, showGroups: false, selection: { kind: "idle" }, busy: false, locked: false,
      error: null, status: null, hint: null, goalRevealed: false, goalMet: false, deadline: null,
      workedStep: null, onWorkedStep: () => undefined, onSelect: () => undefined, onClear: () => undefined,
      onUndo: () => undefined, onRedo: () => undefined, onReset: () => undefined, onHint: () => undefined,
      onBreakdown: () => undefined, draft: EMPTY_DRAFT, onDraft: () => undefined, onSubmit: () => undefined,
      correction: null, corrections: null, stars: null, showStars: false,
    }));
    const table = closed.slice(closed.indexOf("<table"), closed.indexOf("</table>"));
    expect(table).not.toContain("190");
    expect(table).toContain("220");
    expect(closed).toContain("data-groups=\"closed\"");
    expect(closed).not.toContain("meets the objective");
    const build = { ...view, id: "main-coaching", kind: "build" as const, objective: "Lead in every tier.", interactive: true, hintsEnabled: true, breakdownStartsClosed: false };
    const hiddenGoal = renderToStaticMarkup(createElement(Desk, {
      view: build, cells, showGroups: true, selection: { kind: "idle" }, busy: false, locked: false,
      error: null, status: null, hint: null, goalRevealed: false, goalMet: false, deadline: null,
      workedStep: null, onWorkedStep: () => undefined, onSelect: () => undefined, onClear: () => undefined,
      onUndo: () => undefined, onRedo: () => undefined, onReset: () => undefined, onHint: () => undefined,
      onBreakdown: () => undefined, draft: EMPTY_DRAFT, onDraft: () => undefined, onSubmit: () => undefined,
      correction: null, corrections: null, stars: { right_call: true, on_your_own: true, looked_first: true }, showStars: false,
    }));
    expect(hiddenGoal).toContain("data-goal-revealed=\"no\"");
    expect(hiddenGoal).not.toContain("meets the objective");
    expect(hiddenGoal).not.toContain("Right call");
    const shownGoal = renderToStaticMarkup(createElement(Desk, {
      view: build, cells, showGroups: true, selection: { kind: "pass", program: "A", levelId: "mild" }, busy: false, locked: false,
      error: null, status: null, hint: HINTS[0]?.text ?? null, goalRevealed: true, goalMet: false, deadline: null,
      workedStep: null, onWorkedStep: () => undefined, onSelect: () => undefined, onClear: () => undefined,
      onUndo: () => undefined, onRedo: () => undefined, onReset: () => undefined, onHint: () => undefined,
      onBreakdown: () => undefined, draft: EMPTY_DRAFT, onDraft: () => undefined, onSubmit: () => undefined,
      correction: null, corrections: null, stars: null, showStars: true,
    }));
    expect(shownGoal).toContain("does not meet the objective");
    expect(shownGoal).toContain(HINTS[0]?.text ?? "");
  });
});
