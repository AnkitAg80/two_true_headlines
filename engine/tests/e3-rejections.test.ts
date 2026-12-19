import { describe, expect, it } from "vitest";
import {
  applyMove,
  initialState,
  parseMoveInput,
  replay,
  type Cells,
  type EngineEvent,
  type Move,
  type MoveFailureReason,
} from "../src/index";
import { fixedReversalCase, MAIN_START, mainCase } from "./fixtures";

function withPasses(program: "A" | "B", level: "adv" | "fnd", passes: number): Cells {
  const cells: Cells = {
    A: {
      adv: { ...(MAIN_START.A.adv as { size: number; passes: number }) },
      fnd: { ...(MAIN_START.A.fnd as { size: number; passes: number }) },
    },
    B: {
      adv: { ...(MAIN_START.B.adv as { size: number; passes: number }) },
      fnd: { ...(MAIN_START.B.fnd as { size: number; passes: number }) },
    },
  };
  const cell = cells[program][level];
  if (!cell) throw new Error("fixture cell missing");
  cell.passes = passes;
  return cells;
}

function expectRejected(
  state: ReturnType<typeof initialState>,
  move: unknown,
  reason: MoveFailureReason,
): void {
  const before = JSON.stringify(state);
  const result = applyMove(state, move as Move);
  expect(result).toEqual({ ok: false, reason });
  // Rejections cannot change the table or the surrounding state.
  expect(JSON.stringify(state)).toBe(before);
}

describe("E3 rejected moves and unavailable history", () => {
  it("rejects bad programs", () => {
    const state = initialState(mainCase);
    for (const program of ["C", "a", "", "AB", null, 1, ["A", "B"]]) {
      expectRejected(
        state,
        { program, passFrom: "fnd", passTo: "adv" },
        "unknown_program",
      );
    }
  });

  it("rejects extra or missing program fields at the boundary and keeps the frozen reason union", () => {
    const state = initialState(mainCase);

    const invalidShapes: unknown[] = [
      { program: "A", passFrom: "fnd", passTo: "adv", extra: true },
      { program: "A", passFrom: "fnd", passTo: "adv", note: "free text" },
      { program: "A", program2: "B", passFrom: "fnd", passTo: "adv" },
      { program: "A", passFrom: "fnd" },
      { program: "A", passTo: "adv" },
      { passFrom: "fnd", passTo: "adv" },
      { program: "A", passFrom: "", passTo: "adv" },
      { program: "A", passFrom: "fnd", passTo: 2 },
      { program: ["A", "B"], passFrom: "fnd", passTo: "adv" },
      null,
      undefined,
      "A.fnd->adv",
      ["A", "fnd", "adv"],
    ];

    for (const candidate of invalidShapes) {
      expect(parseMoveInput(candidate)).toEqual({ ok: false, reason: "invalid_shape" });
      // applyMove keeps its frozen five-reason union for malformed input.
      expectRejected(state, candidate, "unknown_program");
    }

    const validOrder = { passTo: "adv", program: "A", passFrom: "fnd" };
    expect(parseMoveInput(validOrder)).toEqual({
      ok: true,
      move: { program: "A", passFrom: "fnd", passTo: "adv" },
    });
    expect(parseMoveInput({ program: "B", passFrom: "adv", passTo: "fnd" })).toEqual({
      ok: true,
      move: { program: "B", passFrom: "adv", passTo: "fnd" },
    });
  });

  it("rejects unknown or identical levels", () => {
    const state = initialState(mainCase);

    expectRejected(state, { program: "A", passFrom: "missing", passTo: "adv" }, "unknown_level");
    expectRejected(state, { program: "A", passFrom: "fnd", passTo: "missing" }, "unknown_level");
    expectRejected(state, { program: "B", passFrom: "x", passTo: "y" }, "unknown_level");
    expectRejected(state, { program: "B", passFrom: "fnd", passTo: "FND" }, "unknown_level");

    expectRejected(state, { program: "A", passFrom: "adv", passTo: "adv" }, "same_level");
    expectRejected(state, { program: "A", passFrom: "fnd", passTo: "fnd" }, "same_level");
    expectRejected(state, { program: "B", passFrom: "adv", passTo: "adv" }, "same_level");
    expectRejected(state, { program: "B", passFrom: "fnd", passTo: "fnd" }, "same_level");
  });

  it("rejects empty pass sources with no_pass and order keeps same_level first", () => {
    const emptyAAdv = initialState({ ...mainCase, start: withPasses("A", "adv", 0) });
    const emptyAFnd = initialState({ ...mainCase, start: withPasses("A", "fnd", 0) });
    const emptyBAdv = initialState({ ...mainCase, start: withPasses("B", "adv", 0) });
    const emptyBFnd = initialState({ ...mainCase, start: withPasses("B", "fnd", 0) });

    expectRejected(emptyAAdv, { program: "A", passFrom: "adv", passTo: "fnd" }, "no_pass");
    expectRejected(emptyAFnd, { program: "A", passFrom: "fnd", passTo: "adv" }, "no_pass");
    expectRejected(emptyBAdv, { program: "B", passFrom: "adv", passTo: "fnd" }, "no_pass");
    expectRejected(emptyBFnd, { program: "B", passFrom: "fnd", passTo: "adv" }, "no_pass");

    // Same-level beats emptiness: no pass is drawn from a nonexistent swap.
    expectRejected(emptyAAdv, { program: "A", passFrom: "adv", passTo: "adv" }, "same_level");
    // The untouched program still moves normally.
    expect(
      applyMove(emptyAAdv, { program: "B", passFrom: "adv", passTo: "fnd" }).ok,
    ).toBe(true);
  });

  it("rejects full destinations with no_failure", () => {
    const fullAFnd = initialState({ ...mainCase, start: withPasses("A", "fnd", 40) });
    const fullAAdv = initialState({ ...mainCase, start: withPasses("A", "adv", 10) });
    const fullBAdv = initialState({ ...mainCase, start: withPasses("B", "adv", 40) });
    const fullBFnd = initialState({ ...mainCase, start: withPasses("B", "fnd", 10) });

    expectRejected(fullAFnd, { program: "A", passFrom: "adv", passTo: "fnd" }, "no_failure");
    expectRejected(fullAAdv, { program: "A", passFrom: "fnd", passTo: "adv" }, "no_failure");
    expectRejected(fullBAdv, { program: "B", passFrom: "fnd", passTo: "adv" }, "no_failure");
    expectRejected(fullBFnd, { program: "B", passFrom: "adv", passTo: "fnd" }, "no_failure");

    // Opposite direction from the full cell still has a pass to give and room
    // at the other side only if that side is not full.
    expect(
      applyMove(fullAFnd, { program: "A", passFrom: "fnd", passTo: "adv" }).ok,
    ).toBe(true);
  });

  it("rejects unavailable history actions and moves outside the editor", () => {
    const state = initialState(mainCase);
    const events: EngineEvent[] = [
      { seq: 1, ts: 1000, type: "case_open" },
      { seq: 2, ts: 2000, type: "undo" },
      { seq: 3, ts: 3000, type: "redo" },
      { seq: 4, ts: 4000, type: "move", move: { program: "A", passFrom: "fnd", passTo: "adv" } },
      { seq: 5, ts: 5000, type: "reset" },
    ];

    const inEditor = replay(mainCase, "editor", events);
    expect(inEditor.state.cells).toEqual(MAIN_START);
    expect(inEditor.undo).toHaveLength(0);
    expect(inEditor.redo).toHaveLength(0);

    const worked = replay(mainCase, "worked_example", events);
    expect(worked.state.cells).toEqual(mainCase.controlEnd);
    expect(worked.undo).toHaveLength(0);
    expect(worked.redo).toHaveLength(0);

    const fixedEditor = replay(fixedReversalCase, "editor", events);
    expect(fixedEditor.state.cells).toEqual(fixedReversalCase.table);
    expect(fixedEditor.undo).toHaveLength(0);
    expect(fixedEditor.redo).toHaveLength(0);

    const fixedWorked = replay(fixedReversalCase, "worked_example", events);
    expect(fixedWorked.state.cells).toEqual(fixedReversalCase.table);
    expect(fixedWorked.undo).toHaveLength(0);
    expect(fixedWorked.redo).toHaveLength(0);

    // Replayed logs never mutate the caller's case or state.
    expect(JSON.stringify(state)).toBe(JSON.stringify(initialState(mainCase)));
  });

  it("rejected moves and attempted undo/redo never enter history or change the table", () => {
    const state = initialState(mainCase);
    const log: EngineEvent[] = [
      { seq: 1, ts: 1000, type: "move_rejected", move: { program: "A", passFrom: "fnd", passTo: "adv" }, reason: "no_failure" },
      { seq: 2, ts: 2000, type: "move", move: { program: "A", passFrom: "missing", passTo: "adv" } },
      { seq: 3, ts: 3000, type: "move", move: { program: "A", passFrom: "adv", passTo: "adv" } },
      { seq: 4, ts: 4000, type: "undo" },
      { seq: 5, ts: 5000, type: "redo" },
    ];
    const replayed = replay(mainCase, "editor", log);
    expect(replayed.state.cells).toEqual(MAIN_START);
    expect(replayed.undo).toHaveLength(0);
    expect(replayed.redo).toHaveLength(0);

    // A legal move, a rejected move, then undo returns to start.
    const withUndo: EngineEvent[] = [
      { seq: 1, ts: 1000, type: "move", move: { program: "A", passFrom: "fnd", passTo: "adv" } },
      { seq: 2, ts: 2000, type: "move", move: { program: "A", passFrom: "adv", passTo: "adv" } },
      { seq: 3, ts: 3000, type: "undo" },
    ];
    const undone = replay(mainCase, "editor", withUndo);
    expect(undone.state.cells).toEqual(MAIN_START);
    expect(undone.undo).toHaveLength(0);
    expect(undone.redo).toHaveLength(1);
    expect(state.cells).toEqual(MAIN_START);
  });
});
