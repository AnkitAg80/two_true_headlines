import { compareFractions } from "./fractions";
import {
  PROGRAMS,
  type Case,
  type Cells,
  type Goal,
  type GoalCheck,
  type Level,
  type Move,
  type MoveResult,
  type Program,
  type Rates,
  type State,
  type Fraction,
} from "./types";
import {
  assertValidCase,
  assertValidCells,
  assertValidGoal,
  assertValidState,
  EngineError,
  isPlainObject,
} from "./validation";

export function cloneLevels(levels: readonly Level[]): Level[] {
  return levels.map((level) => ({ id: level.id, label: level.label }));
}

export function cloneCells(cells: Cells): Cells {
  const out: Cells = { A: {}, B: {} };
  for (const program of PROGRAMS) {
    const row = cells[program];
    if (!row) continue;
    for (const [levelId, cell] of Object.entries(row)) {
      out[program][levelId] = { size: cell.size, passes: cell.passes };
    }
  }
  return out;
}

export function cloneState(state: State): State {
  return {
    programs: [...state.programs],
    levels: cloneLevels(state.levels),
    cells: cloneCells(state.cells),
  };
}

/** Build or fixed case -> fresh state. Inputs are never mutated. */
export function initialState(caseValue: Case): State {
  // Editor states may be boundary tables of a published case. controlEnd is
  // the worked-example endpoint and is checked when that case is loaded,
  // not against every reachable start.
  assertValidCase(caseValue, { ignoreControlTotals: true });
  const source = caseValue.kind === "build" ? caseValue.start : caseValue.table;
  return {
    programs: [...PROGRAMS],
    levels: cloneLevels(caseValue.levels),
    cells: cloneCells(source),
  };
}

function fractionAt(
  table: Record<Program, Record<string, Fraction>>,
  program: Program,
  levelId: string,
): Fraction {
  const row = table[program];
  const fraction = Object.hasOwn(row, levelId) ? row[levelId] : undefined;
  if (!fraction) {
    throw new EngineError("invalid_state", `missing rate for ${program}.${levelId}`);
  }
  return fraction;
}

/** Exact per-group and pooled rates. Overall sums before dividing. */
export function rates(state: State): Rates {
  assertValidState(state);

  const perLevel: Record<Program, Record<string, Fraction>> = { A: {}, B: {} };
  const overall: Record<Program, Fraction> = { A: { n: 0, d: 0 }, B: { n: 0, d: 0 } };

  for (const program of PROGRAMS) {
    const row = state.cells[program];
    let totalPasses = 0;
    let totalSize = 0;

    for (const level of state.levels) {
      const cell = row[level.id];
      if (!cell) throw new EngineError("invalid_state", `missing cell ${program}.${level.id}`);
      perLevel[program][level.id] = { n: cell.passes, d: cell.size };
      totalPasses += cell.passes;
      totalSize += cell.size;
    }

    if (!Number.isSafeInteger(totalPasses) || !Number.isSafeInteger(totalSize)) {
      throw new EngineError("invalid_state", "pooled sums exceed the safe integer range");
    }
    overall[program] = { n: totalPasses, d: totalSize };
  }

  return { perLevel, overall };
}

export type MoveInputResult =
  | { ok: true; move: Move }
  | { ok: false; reason: "invalid_shape" };

/**
 * Strict boundary parser. Rejects extra fields, including a second program
 * field, before any state is touched. The engine's applyMove failure union
 * stays frozen at the five contract reasons; boundary code should call this
 * parser to distinguish malformed input from an impossible transition.
 */
export function parseMoveInput(value: unknown): MoveInputResult {
  if (!isPlainObject(value)) return { ok: false, reason: "invalid_shape" };
  const keys = Object.keys(value).sort();
  if (keys.length !== 3 || keys.join(",") !== "passFrom,passTo,program") {
    return { ok: false, reason: "invalid_shape" };
  }
  const { program, passFrom, passTo } = value;
  if (program !== "A" && program !== "B") return { ok: false, reason: "invalid_shape" };
  if (typeof passFrom !== "string" || passFrom.length === 0) return { ok: false, reason: "invalid_shape" };
  if (typeof passTo !== "string" || passTo.length === 0) return { ok: false, reason: "invalid_shape" };
  return { ok: true, move: { program, passFrom, passTo } };
}

/**
 * Exchange one pass from passFrom with one failure from passTo in one
 * program. Sizes and program totals never change. Inputs are not mutated.
 */
export function applyMove(state: State, move: Move): MoveResult {
  assertValidState(state);

  // A malformed shape is a boundary error. Collapsing it to unknown_program
  // keeps the frozen five-reason union; parseMoveInput gives the precise
  // boundary rejection.
  const parsed = parseMoveInput(move);
  if (!parsed.ok) return { ok: false, reason: "unknown_program" };
  const { program, passFrom, passTo } = parsed.move;

  const row = state.cells[program];
  if (!row) return { ok: false, reason: "unknown_program" };

  // Only declared level ids. Bracket lookups would otherwise resolve inherited
  // keys such as "__proto__" and let a forged move mutate Object.prototype.
  const levelIds = new Set(state.levels.map((level) => level.id));
  if (!levelIds.has(passFrom) || !levelIds.has(passTo) || !Object.hasOwn(row, passFrom) || !Object.hasOwn(row, passTo)) {
    return { ok: false, reason: "unknown_level" };
  }

  const source = row[passFrom];
  const destination = row[passTo];
  if (!source || !destination) return { ok: false, reason: "unknown_level" };
  if (passFrom === passTo) return { ok: false, reason: "same_level" };
  if (source.passes <= 0) return { ok: false, reason: "no_pass" };
  if (destination.passes >= destination.size) return { ok: false, reason: "no_failure" };

  const cells = cloneCells(state.cells);
  const nextSource = cells[program][passFrom];
  const nextDestination = cells[program][passTo];
  if (!nextSource || !nextDestination) {
    return { ok: false, reason: "unknown_level" };
  }
  nextSource.passes -= 1;
  nextDestination.passes += 1;

  return {
    ok: true,
    state: {
      programs: [...state.programs],
      levels: cloneLevels(state.levels),
      cells,
    },
  };
}

/** Strict all-required-comparisons goal check for build states. */
export function checkGoal(state: State, goal: Goal): GoalCheck {
  assertValidState(state);
  assertValidGoal(goal);

  const exact = rates(state);
  const groupOther: Program = goal.winsEveryLevel === "A" ? "B" : "A";
  const overallOther: Program = goal.winsOverall === "A" ? "B" : "A";

  const perLevel: Record<string, boolean> = {};
  for (const level of state.levels) {
    const winner = fractionAt(exact.perLevel, goal.winsEveryLevel, level.id);
    const other = fractionAt(exact.perLevel, groupOther, level.id);
    perLevel[level.id] = compareFractions(winner, other) > 0;
  }

  const overallHolds =
    compareFractions(exact.overall[goal.winsOverall], exact.overall[overallOther]) > 0;
  const met = overallHolds && state.levels.every((level) => perLevel[level.id] === true);

  return { met, perLevel, overallHolds };
}

/** Convenience wrapper used by tests and server validators. */
export function assertStateCells(state: State): void {
  assertValidCells(state.cells, state.levels);
}
