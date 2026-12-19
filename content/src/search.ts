import { cmpQ, rate } from "./fraction.js";
import type { Cell, Cells, LevelDef } from "./types.js";

export interface BuildStats {
  reachable: number;
  wins: number;
  min_swaps: number;
  control_swaps: number | null;
}

function cell(passes: number, size: number): Cell {
  return { passes, size };
}

export function totals(cells: Record<string, Cell>, levels: LevelDef[]): { passes: number; size: number } {
  let passes = 0;
  let size = 0;
  for (const level of levels) {
    const c = cells[level.id];
    if (!c) throw new Error(`missing ${level.id}`);
    passes += c.passes;
    size += c.size;
  }
  return { passes, size };
}

export function strictlyGreater(a: Cell, b: Cell): boolean {
  return cmpQ(rate(a.passes, a.size), rate(b.passes, b.size)) > 0;
}

export function programWinsEvery(cells: Cells, levels: LevelDef[], who: "A" | "B"): boolean {
  const other = who === "A" ? "B" : "A";
  return levels.every((level) => {
    const left = cells[who][level.id];
    const right = cells[other][level.id];
    if (!left || !right) return false;
    return strictlyGreater(left, right);
  });
}

export function overallWinner(cells: Cells, levels: LevelDef[]): "A" | "B" | "tie" {
  const a = totals(cells.A, levels);
  const b = totals(cells.B, levels);
  const c = cmpQ(rate(a.passes, a.size), rate(b.passes, b.size));
  return c === 0 ? "tie" : c > 0 ? "A" : "B";
}

function keyOf(passes: number[]): string {
  return passes.join(",");
}

function countDistributions(sizes: number[], total: number): number {
  const memo = new Map<string, number>();
  function rec(i: number, left: number): number {
    if (i === sizes.length - 1) {
      const cap = sizes[i] ?? 0;
      return left >= 0 && left <= cap ? 1 : 0;
    }
    const k = `${i}:${left}`;
    const hit = memo.get(k);
    if (hit !== undefined) return hit;
    const cap = sizes[i] ?? 0;
    let n = 0;
    const lo = Math.max(0, left - sizes.slice(i + 1).reduce((s, x) => s + x, 0));
    const hi = Math.min(cap, left);
    for (let p = lo; p <= hi; p++) n += rec(i + 1, left - p);
    memo.set(k, n);
    return n;
  }
  return rec(0, total);
}

function neighbors(passes: number[], sizes: number[]): number[][] {
  const out: number[][] = [];
  for (let from = 0; from < passes.length; from++) {
    for (let to = 0; to < passes.length; to++) {
      if (from === to) continue;
      const pf = passes[from] ?? 0;
      const pt = passes[to] ?? 0;
      const st = sizes[to] ?? 0;
      if (pf < 1 || st - pt < 1) continue;
      const next = passes.slice();
      next[from] = pf - 1;
      next[to] = pt + 1;
      out.push(next);
    }
  }
  return out;
}

function positiveIncreases(start: number[], end: number[]): number {
  let n = 0;
  for (let i = 0; i < start.length; i++) n += Math.max(0, (end[i] ?? 0) - (start[i] ?? 0));
  return n;
}

export function analyzeBuild(start: Cells, levels: LevelDef[], control?: Cells): BuildStats {
  const sizesA = levels.map((level) => start.A[level.id]?.size ?? 0);
  const sizesB = levels.map((level) => start.B[level.id]?.size ?? 0);
  const startA = levels.map((level) => start.A[level.id]?.passes ?? 0);
  const startB = levels.map((level) => start.B[level.id]?.passes ?? 0);
  const totalA = startA.reduce((s, n) => s + n, 0);
  const totalB = startB.reduce((s, n) => s + n, 0);
  const reachable = countDistributions(sizesA, totalA) * countDistributions(sizesB, totalB);

  const queueA = enumerate(startA, sizesA);
  const queueB = enumerate(startB, sizesB);

  let wins = 0;
  let min = Number.POSITIVE_INFINITY;
  for (const a of queueA) {
    for (const b of queueB) {
      const cells = pair(levels, sizesA, sizesB, a, b);
      if (!programWinsEvery(cells, levels, "A")) continue;
      if (overallWinner(cells, levels) !== "B") continue;
      wins += 1;
      const dist = positiveIncreases(startA, a) + positiveIncreases(startB, b);
      if (dist < min) min = dist;
    }
  }
  let controlSwaps: number | null = null;
  if (control) {
    const ca = levels.map((level) => control.A[level.id]?.passes ?? 0);
    const cb = levels.map((level) => control.B[level.id]?.passes ?? 0);
    controlSwaps = positiveIncreases(startA, ca) + positiveIncreases(startB, cb);
  }
  return { reachable, wins, min_swaps: min, control_swaps: controlSwaps };
}

function enumerate(start: number[], sizes: number[]): number[][] {
  const seen = new Set<string>([keyOf(start)]);
  const queue: number[][] = [start];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    if (!cur) continue;
    for (const next of neighbors(cur, sizes)) {
      const k = keyOf(next);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push(next);
    }
  }
  return queue;
}

function pair(levels: LevelDef[], sizesA: number[], sizesB: number[], a: number[], b: number[]): Cells {
  const A: Record<string, Cell> = {};
  const B: Record<string, Cell> = {};
  levels.forEach((level, i) => {
    A[level.id] = cell(a[i] ?? 0, sizesA[i] ?? 0);
    B[level.id] = cell(b[i] ?? 0, sizesB[i] ?? 0);
  });
  return { A, B };
}

export function passesVector(cells: Record<string, Cell>, levels: LevelDef[]): number[] {
  return levels.map((level) => cells[level.id]?.passes ?? 0);
}
