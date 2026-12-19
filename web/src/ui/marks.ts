import type { Cell } from "../types";

export const MARK_TOTAL = 20;

const SHAPES = {
  square: { on: "\u25A0", off: "\u25A1" },
  diamond: { on: "\u25C6", off: "\u25C7" },
} as const;

/** Number of filled marks out of MARK_TOTAL. Proportional, never rounds a partial group to all or none. */
export function filledMarks(cell: Cell): number {
  if (cell.size <= 0) return 0;
  const raw = Math.round((cell.passes * MARK_TOTAL) / cell.size);
  if (cell.passes > 0 && raw === 0) return 1;
  if (cell.passes < cell.size && raw === MARK_TOTAL) return MARK_TOTAL - 1;
  return raw;
}

/** Square marks for program A, diamond marks for program B. Filled = pass, open = failure. */
export function marks(cell: Cell, shape: "square" | "diamond"): string {
  const on = filledMarks(cell);
  const glyphs = SHAPES[shape];
  return `${glyphs.on.repeat(on)}${glyphs.off.repeat(MARK_TOTAL - on)} ${shape}`;
}
