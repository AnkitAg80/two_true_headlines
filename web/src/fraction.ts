import type { Cell, Cells, ProgramId } from "./types";

/** Exact comparison. Sign of an/ad − bn/bd via cross-multiplication. Display rounding never enters. */
export function cmpRate(an: number, ad: number, bn: number, bd: number): -1 | 0 | 1 {
  const left = BigInt(an) * BigInt(bd);
  const right = BigInt(bn) * BigInt(ad);
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

export function addCells(cells: Cell[]): Cell {
  let passes = 0;
  let size = 0;
  for (const cell of cells) {
    passes += cell.passes;
    size += cell.size;
  }
  return { passes, size };
}

export function overall(table: Cells, program: ProgramId): Cell {
  return addCells(Object.values(table[program]));
}

/**
 * Display-only percent, one decimal place.
 * Not used for goals, scores, stars, or unlocks.
 */
export function displayPercent(passes: number, size: number): string {
  if (size <= 0) return "—";
  const tenths = Math.round((passes * 1000) / size);
  const whole = Math.trunc(tenths / 10);
  const frac = Math.abs(tenths % 10);
  return `${whole}.${frac}%`;
}

export function countLabel(cell: Cell): string {
  const failures = cell.size - cell.passes;
  return `${cell.passes} passes out of ${cell.size} (${failures} failures)`;
}
