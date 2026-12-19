import type { Cell, Cells, ProgramId } from "./types";

/** Exact comparison. Sign of an/ad âˆ’ bn/bd via cross-multiplication. Display rounding never enters. */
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

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Story-specific outcome words, e.g. {pass: "on time", fail: "late"}. Used as-is (no pluralising). */
export type OutcomeNouns = { pass: string; fail: string };

export function countLabel(cell: Cell, nouns?: OutcomeNouns): string {
  const failures = cell.size - cell.passes;
  if (nouns) return `${cell.passes} ${nouns.pass} out of ${cell.size} (${failures} ${nouns.fail})`;
  return `${plural(cell.passes, "pass", "passes")} out of ${cell.size} (${plural(failures, "failure", "failures")})`;
}

/** Compare two tables by program and level id. Key order and extra ids do not matter. */
export function sameCells(left: Cells, right: Cells): boolean {
  for (const program of ["A", "B"] as const) {
    const ids = new Set([...Object.keys(left[program]), ...Object.keys(right[program])]);
    for (const id of ids) {
      const a = Object.hasOwn(left[program], id) ? left[program][id] : undefined;
      const b = Object.hasOwn(right[program], id) ? right[program][id] : undefined;
      if (!a || !b || a.passes !== b.passes || a.size !== b.size) return false;
    }
  }
  return true;
}
