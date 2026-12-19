import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  applyMove,
  initialState,
  replay,
  type Cells,
  type EngineEvent,
  type EventType,
  type Move,
  type Program,
  type State,
} from "../src/index";
import { MAIN_LEVELS, MAIN_START, mainCase } from "./fixtures";

type ModelAction =
  | { type: "move"; move: Move }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "reset" };

interface Model {
  current: Cells;
  undo: Cells[];
  redo: Cells[];
}

function cloneCells(cells: Cells): Cells {
  return JSON.parse(JSON.stringify(cells)) as Cells;
}

function moveArb(): fc.Arbitrary<ModelAction> {
  return fc.record({
    type: fc.constant("move" as const),
    move: fc.record({
      program: fc.constantFrom<Program>("A", "B"),
      passFrom: fc.constantFrom("adv", "fnd", "ghost"),
      passTo: fc.constantFrom("adv", "fnd", "ghost"),
    }),
  });
}

const actionArb: fc.Arbitrary<ModelAction> = fc.oneof(
  { weight: 7, arbitrary: moveArb() },
  { weight: 2, arbitrary: fc.constant<ModelAction>({ type: "undo" }) },
  { weight: 1, arbitrary: fc.constant<ModelAction>({ type: "redo" }) },
  { weight: 1, arbitrary: fc.constant<ModelAction>({ type: "reset" }) },
);

function modelStep(
  model: Model,
  action: ModelAction,
  seq: number,
  ts: number,
): EngineEvent {
  if (action.type === "move") {
    const { program, passFrom, passTo } = action.move;
    const row = model.current[program];
    const source = row[passFrom];
    const destination = row[passTo];
    if (!source || !destination) {
      return { seq, ts, type: "move_rejected", move: action.move, reason: "unknown_level" };
    }
    if (passFrom === passTo) {
      return { seq, ts, type: "move_rejected", move: action.move, reason: "same_level" };
    }
    if (source.passes <= 0) {
      return { seq, ts, type: "move_rejected", move: action.move, reason: "no_pass" };
    }
    if (destination.passes >= destination.size) {
      return { seq, ts, type: "move_rejected", move: action.move, reason: "no_failure" };
    }

    model.undo.push(cloneCells(model.current));
    model.redo.length = 0;
    source.passes -= 1;
    destination.passes += 1;
    return { seq, ts, type: "move", move: action.move };
  }

  if (action.type === "undo") {
    const previous = model.undo.pop();
    if (previous) {
      model.redo.push(cloneCells(model.current));
      model.current = previous;
    }
    return { seq, ts, type: "undo" };
  }

  if (action.type === "redo") {
    const next = model.redo.pop();
    if (next) {
      model.undo.push(cloneCells(model.current));
      model.current = next;
    }
    return { seq, ts, type: "redo" };
  }

  model.current = cloneCells(MAIN_START);
  model.undo.length = 0;
  model.redo.length = 0;
  return { seq, ts, type: "reset" };
}

function assertInvariants(state: State): void {
  expect(state.programs).toEqual(["A", "B"]);
  expect(state.levels).toEqual(MAIN_LEVELS);
  expect(Object.keys(state.cells).sort()).toEqual(["A", "B"]);

  for (const program of ["A", "B"] as const) {
    const row = state.cells[program];
    expect(Object.keys(row).sort()).toEqual(["adv", "fnd"]);
    let totalPasses = 0;
    let totalSize = 0;

    for (const level of MAIN_LEVELS) {
      const cell = row[level.id];
      expect(cell).toBeDefined();
      if (!cell) continue;
      const start = MAIN_START[program][level.id];
      expect(start).toBeDefined();
      // Sizes are locked for the whole run.
      expect(cell.size).toBe(start?.size);
      expect(Number.isSafeInteger(cell.passes)).toBe(true);
      expect(cell.passes).toBeGreaterThanOrEqual(0);
      expect(cell.passes).toBeLessThanOrEqual(cell.size);
      totalPasses += cell.passes;
      totalSize += cell.size;
    }

    expect(totalPasses).toBe(program === "A" ? 33 : 37);
    expect(totalSize).toBe(50);
  }
}

describe("E2 10,000 seeded random actions", () => {
  it("maintains immutability, bounds, totals, undo/redo, redo invalidation and reset against an independent model", () => {
    let totalSteps = 0;
    const caseSnapshot = JSON.stringify(mainCase);

    fc.assert(
      fc.property(fc.array(actionArb, { minLength: 50, maxLength: 50 }), (actions) => {
        const model: Model = {
          current: cloneCells(MAIN_START),
          undo: [],
          redo: [],
        };
        let previousState = initialState(mainCase);
        const events: EngineEvent[] = [];

        for (let index = 0; index < actions.length; index += 1) {
          const action = actions[index];
          if (!action) throw new Error("missing generated action");
          const seq = index + 1;
          const ts = 1_700_000_000_000 + seq * 1000;
          const event = modelStep(model, action, seq, ts);
          events.push(event);
          totalSteps += 1;

          // Accepted and rejected moves both leave the input state untouched.
          if (action.type === "move") {
            const before = JSON.stringify(previousState);
            const direct = applyMove(previousState, action.move);
            expect(JSON.stringify(previousState)).toBe(before);
            if (event.type === "move") {
              expect(direct.ok).toBe(true);
              if (direct.ok) {
                expect(direct.state.cells).toEqual(model.current);
                expect(direct.state.cells).not.toBe(previousState.cells);
                expect(direct.state.cells.A).not.toBe(previousState.cells.A);
                expect(direct.state.cells.A.adv).not.toBe(previousState.cells.A.adv);
              }
            } else {
              expect(direct).toEqual({ ok: false, reason: event.reason });
            }
          }

          const eventsBefore = JSON.stringify(events);
          const replayed = replay(mainCase, "editor", events);
          // Replay never mutates the event log it was handed.
          expect(JSON.stringify(events)).toBe(eventsBefore);
          expect(replayed.state.cells).toEqual(model.current);
          expect(replayed.undo).toEqual(model.undo);
          expect(replayed.redo).toEqual(model.redo);

          assertInvariants(replayed.state);
          previousState = replayed.state;
        }

        // Fresh call with the full log yields the same end state and stacks.
        const finalReplay = replay(mainCase, "editor", events);
        expect(finalReplay.state.cells).toEqual(model.current);
        expect(finalReplay.undo).toEqual(model.undo);
        expect(finalReplay.redo).toEqual(model.redo);
        return true;
      }),
      { seed: 20261219, numRuns: 200 },
    );

    expect(totalSteps).toBe(10_000);
    expect(JSON.stringify(mainCase)).toBe(caseSnapshot);
  });

  it("replays a hand-computed sample trace step by step", () => {
    const trace: Array<{ type: EventType; move?: Move }> = [
      { type: "move", move: { program: "A", passFrom: "fnd", passTo: "adv" } },
      { type: "move", move: { program: "A", passFrom: "adv", passTo: "fnd" } },
      { type: "move", move: { program: "B", passFrom: "fnd", passTo: "adv" } },
      { type: "move", move: { program: "B", passFrom: "fnd", passTo: "adv" } },
      { type: "undo" },
      { type: "undo" },
      { type: "redo" },
      { type: "move", move: { program: "A", passFrom: "fnd", passTo: "adv" } },
      { type: "redo" },
      { type: "reset" },
    ];

    const actions: ModelAction[] = trace.map((entry) =>
      entry.move ? { type: "move", move: entry.move } : { type: entry.type === "undo" ? "undo" : entry.type === "redo" ? "redo" : "reset" },
    );

    const model: Model = { current: cloneCells(MAIN_START), undo: [], redo: [] };
    const events: EngineEvent[] = [];

    actions.forEach((action, index) => {
      const event = modelStep(model, action, index + 1, 1000 + index);
      events.push(event);
      const replayed = replay(mainCase, "editor", events);
      expect(replayed.state.cells).toEqual(model.current);
      expect(replayed.undo).toEqual(model.undo);
      expect(replayed.redo).toEqual(model.redo);
    });

    // Four moves, two undos, one redo, then a new move: that move clears
    // redo and leaves four prior tables. The extra redo is a no-op.
    // Reset returns to start.
    const afterMove = replay(mainCase, "editor", events.slice(0, 8));
    expect(afterMove.undo).toHaveLength(4);
    expect(afterMove.redo).toHaveLength(0);
    expect(afterMove.state.cells.A.adv).toEqual({ size: 10, passes: 8 });
    expect(afterMove.state.cells.A.fnd).toEqual({ size: 40, passes: 25 });
    expect(afterMove.state.cells.B.adv).toEqual({ size: 40, passes: 31 });
    expect(afterMove.state.cells.B.fnd).toEqual({ size: 10, passes: 6 });

    const final = replay(mainCase, "editor", events);
    expect(final.state.cells).toEqual(MAIN_START);
    expect(final.undo).toHaveLength(0);
    expect(final.redo).toHaveLength(0);
  });
});
