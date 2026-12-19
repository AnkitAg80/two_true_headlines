import {
  PROGRAMS,
  type Case,
  type Cell,
  type Cells,
  type Goal,
  type Level,
  type Program,
  type State,
} from "./types";

export class EngineError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "EngineError";
    this.code = code;
  }
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function fail(code: string, message: string): never {
  throw new EngineError(code, message);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function assertValidLevels(levels: readonly Level[]): void {
  if (!Array.isArray(levels)) fail("invalid_levels", "levels must be an array");
  if (levels.length < 2 || levels.length > 3) {
    fail("invalid_levels", "a case must have two or three groups");
  }

  const ids = new Set<string>();
  const labels = new Set<string>();

  for (const level of levels) {
    if (!isPlainObject(level)) fail("invalid_levels", "each level must be an object");
    if (!isNonEmptyString(level.id)) fail("invalid_levels", "level id must be a non-empty string");
    if (!isNonEmptyString(level.label)) fail("invalid_levels", "level label must be a non-empty string");
    if (level.id === "overall") fail("invalid_levels", "level id must not be reserved 'overall'");
    if (level.id.includes(".")) fail("invalid_levels", "level id must not contain a dot");
    if (ids.has(level.id)) fail("invalid_levels", `duplicate level id: ${level.id}`);
    if (labels.has(level.label)) fail("invalid_levels", `duplicate level label: ${level.label}`);
    ids.add(level.id);
    labels.add(level.label);
  }
}

function assertValidCell(cell: Cell, levelId: string, program: Program): void {
  if (!isPlainObject(cell)) {
    fail("invalid_cell", `${program}.${levelId} must be a cell object`);
  }
  if (!Number.isSafeInteger(cell.size) || cell.size <= 0) {
    fail("invalid_cell", `${program}.${levelId}.size must be a positive safe integer`);
  }
  if (!Number.isSafeInteger(cell.passes) || cell.passes < 0 || cell.passes > cell.size) {
    fail("invalid_cell", `${program}.${levelId}.passes must be an integer from 0 through size`);
  }
}

export function assertValidCells(cells: Cells, levels: readonly Level[]): void {
  if (!isPlainObject(cells)) fail("invalid_cells", "cells must be an object");

  const cellKeys = Object.keys(cells).sort();
  if (cellKeys.length !== PROGRAMS.length || cellKeys.join(",") !== [...PROGRAMS].sort().join(",")) {
    fail("invalid_cells", "cells must contain exactly programs A and B");
  }

  const levelIds = levels.map((level) => level.id).sort();

  for (const program of PROGRAMS) {
    const row = cells[program];
    if (!isPlainObject(row)) fail("invalid_cells", `cells.${program} must be an object`);
    const rowKeys = Object.keys(row).sort();
    if (rowKeys.length !== levelIds.length || rowKeys.join(",") !== levelIds.join(",")) {
      fail("invalid_cells", `cells.${program} must contain exactly the declared level ids`);
    }

    let totalSize = 0;
    let totalPasses = 0;
    for (const levelId of levelIds) {
      const cell = row[levelId];
      if (!cell) fail("invalid_cells", `missing cell ${program}.${levelId}`);
      assertValidCell(cell, levelId, program);
      totalSize += cell.size;
      totalPasses += cell.passes;
      if (!Number.isSafeInteger(totalSize)) {
        fail("invalid_cells", `${program} size sum exceeds the safe integer range`);
      }
      if (!Number.isSafeInteger(totalPasses)) {
        fail("invalid_cells", `${program} passes sum exceeds the safe integer range`);
      }
    }
  }
}

export function assertValidState(state: State): void {
  if (!isPlainObject(state)) fail("invalid_state", "state must be an object");
  if (!Array.isArray(state.programs)) fail("invalid_state", "state.programs must be an array");
  if (state.programs.length !== PROGRAMS.length) {
    fail("invalid_state", "state.programs must be [A, B]");
  }
  for (let i = 0; i < PROGRAMS.length; i += 1) {
    if (state.programs[i] !== PROGRAMS[i]) fail("invalid_state", "state.programs must be [A, B]");
  }
  assertValidLevels(state.levels);
  assertValidCells(state.cells, state.levels);
}

export function assertValidProgramLabels(programs: { A: string; B: string }): void {
  if (!isPlainObject(programs)) fail("invalid_programs", "programs must be an object");
  const keys = Object.keys(programs).sort();
  if (keys.length !== 2 || keys.join(",") !== "A,B") {
    fail("invalid_programs", "programs must contain exactly labels A and B");
  }
  if (!isNonEmptyString(programs.A) || !isNonEmptyString(programs.B)) {
    fail("invalid_programs", "program labels must be non-empty strings");
  }
}

export function assertValidGoal(goal: Goal): void {
  if (!isPlainObject(goal)) fail("invalid_goal", "goal must be an object");
  if (goal.type !== "reversal") fail("invalid_goal", "goal.type must be 'reversal'");
  if (goal.winsEveryLevel !== "A" && goal.winsEveryLevel !== "B") {
    fail("invalid_goal", "goal.winsEveryLevel must be A or B");
  }
  if (goal.winsOverall !== "A" && goal.winsOverall !== "B") {
    fail("invalid_goal", "goal.winsOverall must be A or B");
  }
}

function sameSizesAndTotals(left: Cells, right: Cells, levels: readonly Level[]): boolean {
  for (const program of PROGRAMS) {
    let leftPasses = 0;
    let rightPasses = 0;
    for (const level of levels) {
      const a = left[program][level.id];
      const b = right[program][level.id];
      if (!a || !b || a.size !== b.size) return false;
      leftPasses += a.passes;
      rightPasses += b.passes;
    }
    if (leftPasses !== rightPasses) return false;
  }
  return true;
}

export function assertValidCase(caseValue: Case, options?: { ignoreControlTotals?: boolean }): void {
  if (!isPlainObject(caseValue)) fail("invalid_case", "case must be an object");
  if (caseValue.kind !== "build" && caseValue.kind !== "transfer" && caseValue.kind !== "test") {
    fail("invalid_case", "case.kind must be build, transfer or test");
  }
  assertValidLevels(caseValue.levels);
  assertValidProgramLabels(caseValue.programs);

  if (caseValue.kind === "build") {
    if (!caseValue.start) fail("invalid_case", "a build case requires start cells");
    if ("table" in caseValue && caseValue.table !== undefined) {
      fail("invalid_case", "a build case must not have a fixed table");
    }
    assertValidGoal(caseValue.goal);
    if (!Number.isSafeInteger(caseValue.min_swaps) || caseValue.min_swaps <= 0) {
      fail("invalid_case", "a build case requires a positive integer min_swaps");
    }
    assertValidCells(caseValue.start, caseValue.levels);

    if (caseValue.controlEnd !== undefined) {
      assertValidCells(caseValue.controlEnd, caseValue.levels);
      if (!options?.ignoreControlTotals && !sameSizesAndTotals(caseValue.start, caseValue.controlEnd, caseValue.levels)) {
        fail("invalid_case", "controlEnd must preserve start sizes and program totals");
      }
    }

    if (caseValue.solutions !== undefined && !Array.isArray(caseValue.solutions)) {
      fail("invalid_case", "solutions must be an array when present");
    }
    return;
  }

  if (!caseValue.table) fail("invalid_case", "a fixed case requires table cells");
  if ("start" in caseValue && caseValue.start !== undefined) {
    fail("invalid_case", "a fixed case must not have start cells");
  }
  if ("goal" in caseValue && caseValue.goal !== undefined) {
    fail("invalid_case", "a fixed case must not have a goal");
  }
  if ("controlEnd" in caseValue && caseValue.controlEnd !== undefined) {
    fail("invalid_case", "a fixed case must not have controlEnd");
  }
  if ("solutions" in caseValue && caseValue.solutions !== undefined) {
    fail("invalid_case", "a fixed case must not have solutions");
  }
  assertValidCells(caseValue.table, caseValue.levels);
}

export interface ParsedCellRef {
  program: Program;
  row: string;
}

/** Parse `A.level` or `B.overall`. Level ids cannot contain dots. */
export function parseCellRef(ref: unknown): ParsedCellRef | null {
  if (typeof ref !== "string") return null;
  const dot = ref.indexOf(".");
  if (dot <= 0 || dot === ref.length - 1) return null;
  if (ref.indexOf(".", dot + 1) !== -1) return null;
  const program = ref.slice(0, dot);
  const row = ref.slice(dot + 1);
  if (program !== "A" && program !== "B") return null;
  if (row.length === 0) return null;
  return { program, row };
}

/** Validate an unordered pair of distinct cell references for one row. */
export function parseNumbersPair(value: unknown): readonly [string, string] | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const first = value[0];
  const second = value[1];
  if (typeof first !== "string" || typeof second !== "string") return null;
  const a = parseCellRef(first);
  const b = parseCellRef(second);
  if (!a || !b) return null;
  if (first === second) return null;
  if (a.row !== b.row) return null;
  if (a.program === b.program) return null;
  return [first, second];
}
