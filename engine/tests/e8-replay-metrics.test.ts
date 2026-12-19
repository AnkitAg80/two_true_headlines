import { describe, expect, it } from "vitest";
import {
  checkGoal,
  initialState,
  metrics,
  replay,
  type EngineEvent,
} from "../src/index";
import { fixedReversalCase, mainCase, MAIN_CONTROL_END } from "./fixtures";

function event(
  seq: number,
  ts: number,
  type: EngineEvent["type"],
  extra: Partial<EngineEvent> = {},
): EngineEvent {
  return { seq, ts, type, ...extra };
}

describe("E8 event-only replay and metrics", () => {
  const timeline: EngineEvent[] = [
    event(1, 1000, "case_open"),
    event(2, 2000, "move", { move: { program: "A", passFrom: "fnd", passTo: "adv" } }),
    event(3, 3000, "move", { move: { program: "A", passFrom: "adv", passTo: "fnd" } }),
    event(4, 3500, "move_rejected", { reason: "same_level" }),
    event(5, 4000, "breakdown_open"),
    event(6, 5000, "reset"),
    event(7, 6000, "move", { move: { program: "A", passFrom: "fnd", passTo: "adv" } }),
    event(8, 7000, "move", { move: { program: "B", passFrom: "fnd", passTo: "adv" }, goalMet: true }),
    event(9, 8000, "move", { move: { program: "A", passFrom: "adv", passTo: "fnd" } }),
    event(10, 9000, "undo"),
    event(11, 9500, "redo"),
    event(12, 10000, "undo"),
    event(13, 11000, "commit_submit"),
  ];

  it("matches a hand timeline including reset, rejection, undo, redo and first goal", () => {
    const result = metrics(timeline);
    expect(result).toEqual({
      moves: 5,
      rejected_moves: 1,
      resets: 1,
      hints: 0,
      seconds_on_case: 10,
      moves_to_goal: 4,
      seconds_to_goal: 6,
      opened_breakdown: true,
    });
  });

  it("replays the same final state and history stacks as the hand timeline", () => {
    const result = replay(mainCase, "editor", timeline);
    expect(result.state.cells).toEqual({
      A: { adv: { size: 10, passes: 8 }, fnd: { size: 40, passes: 25 } },
      B: { adv: { size: 40, passes: 31 }, fnd: { size: 10, passes: 6 } },
    });
    expect(result.undo).toHaveLength(2);
    expect(result.redo).toHaveLength(1);
    expect(checkGoal(result.state, mainCase.goal).met).toBe(true);
  });

  it("sorts by sequence, so a shuffled event log gives identical results", () => {
    const shuffled = [...timeline].reverse();
    expect(metrics(shuffled)).toEqual(metrics(timeline));
    expect(replay(mainCase, "editor", shuffled).state).toEqual(
      replay(mainCase, "editor", timeline).state,
    );
  });

  it("reports null goal times when the goal was never reached", () => {
    const log: EngineEvent[] = [
      event(1, 1000, "case_open"),
      event(2, 2000, "move", { move: { program: "A", passFrom: "fnd", passTo: "adv" } }),
      event(3, 5000, "commit_submit"),
    ];
    expect(metrics(log)).toEqual({
      moves: 1,
      rejected_moves: 0,
      resets: 0,
      hints: 0,
      seconds_on_case: 4,
      moves_to_goal: null,
      seconds_to_goal: null,
      opened_breakdown: false,
    });
    expect(replay(mainCase, "editor", log).state.cells.A.adv).toEqual({ size: 10, passes: 8 });
  });

  it("counts breakdown_open only when it occurs before commit_submit", () => {
    const log: EngineEvent[] = [
      event(1, 1000, "case_open"),
      event(2, 2000, "move", { move: { program: "A", passFrom: "fnd", passTo: "adv" } }),
      event(3, 5000, "commit_submit"),
      event(4, 6000, "breakdown_open"),
    ];
    expect(metrics(log).opened_breakdown).toBe(false);
  });

  it("uses the first case_open for late re-entry", () => {
    const log: EngineEvent[] = [
      event(1, 1000, "case_open"),
      event(2, 5000, "case_open"),
      event(3, 11000, "commit_submit"),
    ];
    const result = metrics(log);
    expect(result.seconds_on_case).toBe(10);
    expect(result.moves_to_goal).toBeNull();
  });

  it("counts accepted swaps up to a goalMet flag on history navigation", () => {
    const log: EngineEvent[] = [
      event(1, 1000, "case_open"),
      event(2, 2000, "move", { move: { program: "A", passFrom: "fnd", passTo: "adv" } }),
      event(3, 3000, "move", { move: { program: "B", passFrom: "fnd", passTo: "adv" } }),
      event(4, 4000, "undo", { goalMet: true }),
      event(5, 5000, "commit_submit"),
    ];
    const result = metrics(log);
    expect(result.moves).toBe(2);
    expect(result.moves_to_goal).toBe(2);
    expect(result.seconds_to_goal).toBe(3);
  });

  it("counts hint_shown events, not hint_request events", () => {
    const log: EngineEvent[] = [
      event(1, 1000, "case_open"),
      event(2, 2000, "hint_request"),
      event(3, 2100, "hint_shown", { hintId: "hint-1" }),
      event(4, 5000, "commit_submit"),
    ];
    expect(metrics(log).hints).toBe(1);
  });

  it("restores the immutable start on reset and clears both stacks", () => {
    const log: EngineEvent[] = [
      event(1, 1000, "case_open"),
      event(2, 2000, "move", { move: { program: "A", passFrom: "fnd", passTo: "adv" } }),
      event(3, 3000, "move", { move: { program: "B", passFrom: "fnd", passTo: "adv" } }),
      event(4, 4000, "reset"),
    ];
    const result = replay(mainCase, "editor", log);
    expect(result.state).toEqual(initialState(mainCase));
    expect(result.undo).toHaveLength(0);
    expect(result.redo).toHaveLength(0);
  });

  it("clears redo after a new move and ignores unavailable history actions", () => {
    const log: EngineEvent[] = [
      event(1, 1000, "undo"),
      event(2, 2000, "redo"),
      event(3, 3000, "move", { move: { program: "A", passFrom: "fnd", passTo: "adv" } }),
      event(4, 4000, "move", { move: { program: "B", passFrom: "fnd", passTo: "adv" } }),
      event(5, 5000, "undo"),
      event(6, 6000, "redo"),
      event(7, 6100, "redo"),
      event(8, 7000, "move", { move: { program: "A", passFrom: "adv", passTo: "fnd" } }),
    ];
    const result = replay(mainCase, "editor", log);
    expect(result.undo).toHaveLength(3);
    expect(result.redo).toHaveLength(0);
    expect(result.state.cells.A.adv).toEqual({ size: 10, passes: 7 });
    expect(result.state.cells.B.adv).toEqual({ size: 40, passes: 31 });
  });

  it("rejects moves, reset and history outside the editor", () => {
    const log: EngineEvent[] = [
      event(1, 1000, "case_open"),
      event(2, 2000, "move", { move: { program: "A", passFrom: "fnd", passTo: "adv" } }),
      event(3, 3000, "undo"),
      event(4, 4000, "redo"),
      event(5, 5000, "reset"),
    ];

    const fixedEditor = replay(fixedReversalCase, "editor", log);
    expect(fixedEditor.state.cells).toEqual(fixedReversalCase.table);
    expect(fixedEditor.undo).toHaveLength(0);
    expect(fixedEditor.redo).toHaveLength(0);

    const fixedWorked = replay(fixedReversalCase, "worked_example", log);
    expect(fixedWorked.state.cells).toEqual(fixedReversalCase.table);

    const workedMain = replay(mainCase, "worked_example", log);
    expect(workedMain.state.cells).toEqual(MAIN_CONTROL_END);
    expect(workedMain.undo).toHaveLength(0);
    expect(workedMain.redo).toHaveLength(0);
    expect(workedMain.state.cells).not.toEqual(mainCase.start);
  });

  it("leaves inputs unchanged", () => {
    const snapshot = JSON.parse(JSON.stringify(timeline)) as EngineEvent[];
    const caseSnapshot = JSON.parse(JSON.stringify(mainCase)) as typeof mainCase;
    replay(mainCase, "editor", timeline);
    metrics(timeline);
    expect(timeline).toEqual(snapshot);
    expect(mainCase).toEqual(caseSnapshot);
  });
});
