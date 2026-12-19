import type { Cell, Cells, MoveAction, ProgramId } from "./types";

export type MoveReason = "unknown_program" | "unknown_level" | "same_level" | "no_pass" | "no_failure";

export function cloneCells(table: Cells): Cells {
  const copy = (row: Record<string, Cell>): Record<string, Cell> => {
    const next: Record<string, Cell> = {};
    for (const [id, cell] of Object.entries(row)) {
      next[id] = { passes: cell.passes, size: cell.size };
    }
    return next;
  };
  return { A: copy(table.A), B: copy(table.B) };
}

export function applyMove(
  table: Cells,
  move: Pick<MoveAction, "program" | "passFrom" | "passTo">,
): { ok: true; cells: Cells } | { ok: false; reason: MoveReason } {
  if (move.program !== "A" && move.program !== "B") {
    return { ok: false, reason: "unknown_program" };
  }
  if (move.passFrom === move.passTo) return { ok: false, reason: "same_level" };
  const row = table[move.program];
  const from = row[move.passFrom];
  const to = row[move.passTo];
  if (!from || !to) return { ok: false, reason: "unknown_level" };
  if (from.passes <= 0) return { ok: false, reason: "no_pass" };
  if (to.passes >= to.size) return { ok: false, reason: "no_failure" };
  const cells = cloneCells(table);
  const nextFrom = cells[move.program][move.passFrom];
  const nextTo = cells[move.program][move.passTo];
  if (!nextFrom || !nextTo) return { ok: false, reason: "unknown_level" };
  nextFrom.passes -= 1;
  nextTo.passes += 1;
  return { ok: true, cells };
}

export function programTotals(table: Cells, program: ProgramId): { passes: number; size: number } {
  let passes = 0;
  let size = 0;
  for (const cell of Object.values(table[program])) {
    passes += cell.passes;
    size += cell.size;
  }
  return { passes, size };
}

export type DeskHistory = {
  undo: Cells[];
  current: Cells;
  redo: Cells[];
};

export function historyFrom(start: Cells): DeskHistory {
  return { undo: [], current: cloneCells(start), redo: [] };
}

export function historyMove(history: DeskHistory, move: Pick<MoveAction, "program" | "passFrom" | "passTo">):
  | { ok: true; history: DeskHistory }
  | { ok: false; reason: MoveReason } {
  const applied = applyMove(history.current, move);
  if (!applied.ok) return applied;
  return {
    ok: true,
    history: {
      undo: [...history.undo, cloneCells(history.current)],
      current: applied.cells,
      redo: [],
    },
  };
}

export function historyUndo(history: DeskHistory): DeskHistory | null {
  const previous = history.undo[history.undo.length - 1];
  if (!previous) return null;
  return {
    undo: history.undo.slice(0, -1),
    current: cloneCells(previous),
    redo: [...history.redo, cloneCells(history.current)],
  };
}

export function historyRedo(history: DeskHistory): DeskHistory | null {
  const next = history.redo[history.redo.length - 1];
  if (!next) return null;
  return {
    undo: [...history.undo, cloneCells(history.current)],
    current: cloneCells(next),
    redo: history.redo.slice(0, -1),
  };
}

export function historyReset(start: Cells): DeskHistory {
  return historyFrom(start);
}
