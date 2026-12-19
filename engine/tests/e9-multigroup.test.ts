import { describe, expect, it } from "vitest";
import {
  applyMove,
  assertValidLevels,
  checkGoal,
  EngineError,
  initialState,
  rates,
  type BuildCase,
  type Cells,
  type Level,
  type State,
} from "../src/index";
import {
  MAIN_LEVELS,
  mainCase,
  THREE_LEVELS,
  THREE_START,
  threeGroupCase,
} from "./fixtures";

const PROGRAMS = ["A", "B"] as const;

function copyCells(cells: Cells): Cells {
  return JSON.parse(JSON.stringify(cells)) as Cells;
}

function codeOf(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(EngineError);
    return (error as EngineError).code;
  }
  throw new Error("expected function to throw EngineError");
}

function exerciseAllPairs(levels: readonly Level[], startCells: Cells): Set<string> {
  const startState: State = {
    programs: [...PROGRAMS],
    levels: levels.map((level) => ({ ...level })),
    cells: copyCells(startCells),
  };
  const snapshot = JSON.stringify(startState);
  const seen = new Set<string>();
  const expectedPairs = 2 * levels.length * (levels.length - 1);
  let checked = 0;

  for (const program of PROGRAMS) {
    const other = program === "A" ? "B" : "A";
    for (const from of levels) {
      for (const to of levels) {
        if (from.id === to.id) continue;
        const result = applyMove(startState, {
          program,
          passFrom: from.id,
          passTo: to.id,
        });
        // Every ordered pair is legal on these curated starts.
        expect(result.ok).toBe(true);
        if (!result.ok) continue;
        checked += 1;
        seen.add(`${program}:${from.id}->${to.id}`);

        const before = startCells[program];
        const after = result.state.cells[program];
        const sourceBefore = before[from.id];
        const destinationBefore = before[to.id];
        if (!sourceBefore || !destinationBefore) throw new Error("fixture missing cell");

        // Source loses one pass, destination gains one.
        expect(after[from.id]?.passes).toBe(sourceBefore.passes - 1);
        expect(after[to.id]?.passes).toBe(destinationBefore.passes + 1);

        // Sizes stay locked everywhere.
        for (const level of levels) {
          expect(after[level.id]?.size).toBe(before[level.id]?.size);
          expect(after[level.id]?.passes).toBeGreaterThanOrEqual(0);
          expect(after[level.id]?.passes).toBeLessThanOrEqual(after[level.id]?.size ?? -1);
          expect(Number.isSafeInteger(after[level.id]?.passes)).toBe(true);
        }

        // Untouched groups in the same program are byte-identical.
        for (const level of levels) {
          if (level.id === from.id || level.id === to.id) continue;
          expect(after[level.id]).toEqual(before[level.id]);
        }

        // The other program is untouched, both by value and by reference.
        expect(result.state.cells[other]).toEqual(startCells[other]);
        expect(result.state.cells[other]).not.toBe(startState.cells[other]);
        expect(result.state.cells[program]).not.toBe(startState.cells[program]);
        expect(after[from.id]).not.toBe(before[from.id]);
        expect(after[to.id]).not.toBe(before[to.id]);

        // Conserved totals per program.
        for (const p of PROGRAMS) {
          let beforePasses = 0;
          let afterPasses = 0;
          let beforeSize = 0;
          let afterSize = 0;
          for (const level of levels) {
            const beforeCell = startCells[p][level.id];
            const afterCell = result.state.cells[p][level.id];
            if (!beforeCell || !afterCell) throw new Error("cell lost");
            beforePasses += beforeCell.passes;
            afterPasses += afterCell.passes;
            beforeSize += beforeCell.size;
            afterSize += afterCell.size;
          }
          expect(afterPasses).toBe(beforePasses);
          expect(afterSize).toBe(beforeSize);
        }

        // Levels metadata and input state are untouched.
        expect(result.state.levels).toEqual(levels);
        expect(JSON.stringify(startState)).toBe(snapshot);
      }
    }
  }

  expect(checked).toBe(expectedPairs);
  expect(seen.size).toBe(expectedPairs);
  return seen;
}

function threeLevelCells(
  a: { strong: number; mid: number; weak: number },
  b: { strong: number; mid: number; weak: number },
): Cells {
  return {
    A: {
      strong: { size: 10, passes: a.strong },
      mid: { size: 30, passes: a.mid },
      weak: { size: 60, passes: a.weak },
    },
    B: {
      strong: { size: 60, passes: b.strong },
      mid: { size: 30, passes: b.mid },
      weak: { size: 10, passes: b.weak },
    },
  };
}

describe("E9 two- and three-group mechanics and goal strictness", () => {
  it("exercises every ordered source/destination pair in both programs for two groups", () => {
    const seen = exerciseAllPairs(MAIN_LEVELS, mainCase.start);
    expect([...seen].sort()).toEqual(
      [
        "A:adv->fnd",
        "A:fnd->adv",
        "B:adv->fnd",
        "B:fnd->adv",
      ].sort(),
    );
  });

  it("exercises every ordered pair for three groups, including first to last", () => {
    const seen = exerciseAllPairs(THREE_LEVELS, THREE_START);
    expect(seen.size).toBe(12);
    for (const program of PROGRAMS) {
      // First-to-last and last-to-first crossed pairs.
      expect(seen.has(`${program}:strong->weak`)).toBe(true);
      expect(seen.has(`${program}:weak->strong`)).toBe(true);
      expect(seen.has(`${program}:strong->mid`)).toBe(true);
      expect(seen.has(`${program}:mid->strong`)).toBe(true);
      expect(seen.has(`${program}:mid->weak`)).toBe(true);
      expect(seen.has(`${program}:weak->mid`)).toBe(true);
    }

    // A concrete first-to-last swap on A keeps B and the middle group fixed.
    const start = initialState(threeGroupCase);
    const result = applyMove(start, { program: "A", passFrom: "strong", passTo: "weak" });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.state.cells.A.strong).toEqual({ size: 10, passes: 7 });
      expect(result.state.cells.A.mid).toEqual(THREE_START.A.mid);
      expect(result.state.cells.A.weak).toEqual({ size: 60, passes: 25 });
      expect(result.state.cells.B).toEqual(THREE_START.B);
    }
  });

  it("requires strict victory in every group, so a middle tie or loss blocks the goal", () => {
    const goal = threeGroupCase.goal;

    // A wins all three groups strictly and B still wins overall: 65/100 vs 66/100.
    const strict = threeLevelCells(
      { strong: 9, mid: 16, weak: 40 },
      { strong: 50, mid: 15, weak: 1 },
    );
    const strictState: State = {
      programs: [...PROGRAMS],
      levels: THREE_LEVELS,
      cells: strict,
    };
    const strictRates = rates(strictState);
    expect(strictRates.overall.A).toEqual({ n: 65, d: 100 });
    expect(strictRates.overall.B).toEqual({ n: 66, d: 100 });
    expect(strictRates.perLevel.A.mid).toEqual({ n: 16, d: 30 });
    expect(strictRates.perLevel.B.mid).toEqual({ n: 15, d: 30 });
    const strictGoal = checkGoal(strictState, goal);
    expect(strictGoal.perLevel).toEqual({ strong: true, mid: true, weak: true });
    expect(strictGoal.overallHolds).toBe(true);
    expect(strictGoal.met).toBe(true);

    // Tie only in the middle group: 15/30 vs 15/30. Strong and weak still won.
    const tiedMiddle: State = {
      programs: [...PROGRAMS],
      levels: THREE_LEVELS,
      cells: threeLevelCells(
        { strong: 9, mid: 15, weak: 40 },
        { strong: 50, mid: 15, weak: 1 },
      ),
    };
    const tiedRates = rates(tiedMiddle);
    const aMid = tiedRates.perLevel.A.mid;
    const bMid = tiedRates.perLevel.B.mid;
    if (!aMid || !bMid) throw new Error("missing middle-group rate");
    expect(aMid.n * bMid.d).toBe(bMid.n * aMid.d);
    expect(tiedRates.overall.A).toEqual({ n: 64, d: 100 });
    expect(tiedRates.overall.B).toEqual({ n: 66, d: 100 });
    const tiedGoal = checkGoal(tiedMiddle, goal);
    expect(tiedGoal.perLevel).toEqual({ strong: true, mid: false, weak: true });
    expect(tiedGoal.overallHolds).toBe(true);
    expect(tiedGoal.met).toBe(false);

    // Loss only in the middle group: 10/30 (33.3%) vs 15/30 (50%).
    const lostMiddle: State = {
      programs: [...PROGRAMS],
      levels: THREE_LEVELS,
      cells: threeLevelCells(
        { strong: 9, mid: 10, weak: 40 },
        { strong: 50, mid: 15, weak: 1 },
      ),
    };
    const lostRates = rates(lostMiddle);
    expect(lostRates.perLevel.A.mid).toEqual({ n: 10, d: 30 });
    expect(lostRates.perLevel.B.mid).toEqual({ n: 15, d: 30 });
    expect(lostRates.overall.A).toEqual({ n: 59, d: 100 });
    expect(lostRates.overall.B).toEqual({ n: 66, d: 100 });
    const lostGoal = checkGoal(lostMiddle, goal);
    expect(lostGoal.perLevel).toEqual({ strong: true, mid: false, weak: true });
    expect(lostGoal.overallHolds).toBe(true);
    expect(lostGoal.met).toBe(false);
  });

  it("rejects mismatched groups between levels and cell rows", () => {
    const valid = initialState(threeGroupCase);

    const missingWeak: State = {
      programs: [...PROGRAMS],
      levels: THREE_LEVELS,
      cells: {
        A: {
          strong: valid.cells.A.strong as { size: number; passes: number },
          mid: valid.cells.A.mid as { size: number; passes: number },
        },
        B: {
          strong: valid.cells.B.strong as { size: number; passes: number },
          mid: valid.cells.B.mid as { size: number; passes: number },
        },
      },
    };
    expect(codeOf(() => rates(missingWeak))).toBe("invalid_cells");
    expect(
      codeOf(() => applyMove(missingWeak, { program: "A", passFrom: "strong", passTo: "mid" })),
    ).toBe("invalid_cells");
    expect(codeOf(() => checkGoal(missingWeak, threeGroupCase.goal))).toBe("invalid_cells");

    const extraGroup: State = {
      programs: [...PROGRAMS],
      levels: THREE_LEVELS,
      cells: {
        A: { ...valid.cells.A, extra: { size: 10, passes: 5 } },
        B: { ...valid.cells.B, extra: { size: 10, passes: 5 } },
      },
    };
    expect(codeOf(() => rates(extraGroup))).toBe("invalid_cells");

    const mismatchedRows: State = {
      programs: [...PROGRAMS],
      levels: THREE_LEVELS,
      cells: {
        A: { ...valid.cells.A },
        B: {
          strong: valid.cells.B.strong as { size: number; passes: number },
          mid: valid.cells.B.mid as { size: number; passes: number },
          other: { size: 10, passes: 5 },
        },
      },
    };
    expect(codeOf(() => rates(mismatchedRows))).toBe("invalid_cells");

    // A build case whose start table does not match its declared levels.
    const mismatchedCase: BuildCase = {
      ...threeGroupCase,
      start: copyCells(mainCase.start),
    };
    expect(codeOf(() => initialState(mismatchedCase))).toBe("invalid_cells");
  });

  it("rejects unsupported group counts and malformed level definitions", () => {
    const oneLevel: readonly Level[] = [{ id: "only", label: "Only" }];
    const fourLevels: readonly Level[] = [
      { id: "a", label: "A group" },
      { id: "b", label: "B group" },
      { id: "c", label: "C group" },
      { id: "d", label: "D group" },
    ];

    const oneLevelState: State = {
      programs: [...PROGRAMS],
      levels: oneLevel,
      cells: {
        A: { only: { size: 10, passes: 5 } },
        B: { only: { size: 10, passes: 5 } },
      },
    };
    expect(codeOf(() => rates(oneLevelState))).toBe("invalid_levels");
    expect(codeOf(() => checkGoal(oneLevelState, mainCase.goal))).toBe("invalid_levels");

    const zeroLevelState: State = {
      programs: [...PROGRAMS],
      levels: [],
      cells: { A: {}, B: {} },
    };
    expect(codeOf(() => rates(zeroLevelState))).toBe("invalid_levels");

    const fourLevelState: State = {
      programs: [...PROGRAMS],
      levels: fourLevels,
      cells: {
        A: Object.fromEntries(fourLevels.map((level) => [level.id, { size: 10, passes: 5 }])),
        B: Object.fromEntries(fourLevels.map((level) => [level.id, { size: 10, passes: 5 }])),
      },
    };
    expect(codeOf(() => rates(fourLevelState))).toBe("invalid_levels");

    expect(() => assertValidLevels([{ id: "only", label: "Only" }])).toThrow(EngineError);
    expect(() => assertValidLevels(fourLevels)).toThrow(EngineError);
    expect(() =>
      assertValidLevels([
        { id: "dup", label: "One" },
        { id: "dup", label: "Two" },
      ]),
    ).toThrow(EngineError);
    expect(() =>
      assertValidLevels([
        { id: "overall", label: "Reserved" },
        { id: "weak", label: "Weak" },
      ]),
    ).toThrow(EngineError);
    expect(() =>
      assertValidLevels([
        { id: "a.b", label: "Dotted" },
        { id: "weak", label: "Weak" },
      ]),
    ).toThrow(EngineError);
  });
});
