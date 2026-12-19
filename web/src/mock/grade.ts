import { cmpRate, overall } from "../fraction";
import { headlineLabel } from "../options";
import type { Cells, Comparison } from "../types";
import type { PrivateCase } from "./catalog";

export type ScoreItems = {
  comparison: 0 | 1;
  numbers: 0 | 1;
  headline: 0 | 1;
  limitation: 0 | 1;
  total: number;
};

export function goalMet(spec: PrivateCase, table: Cells): boolean {
  if (spec.kind !== "build") return false;
  for (const level of spec.levels) {
    const a = table.A[level.id];
    const b = table.B[level.id];
    if (!a || !b) return false;
    if (cmpRate(a.passes, a.size, b.passes, b.size) <= 0) return false;
  }
  const aAll = overall(table, "A");
  const bAll = overall(table, "B");
  return cmpRate(bAll.passes, bAll.size, aAll.passes, aAll.size) > 0;
}

export function sameNumberSet(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== 2 || right.length !== 2) return false;
  const a = new Set(left);
  return right.every((item) => a.has(item));
}

export function scoreCommit(
  commit: { comparison: Comparison; numbers: readonly string[]; headline: 0 | 1 | 2 | 3; limitation: 0 | 1 | 2 | 3 },
  key: PrivateCase["key"],
): ScoreItems {
  const comparison: 0 | 1 = commit.comparison === key.comparison ? 1 : 0;
  const numbers: 0 | 1 = sameNumberSet(commit.numbers, key.numbers) ? 1 : 0;
  const headline: 0 | 1 = commit.headline === key.headline ? 1 : 0;
  const limitation: 0 | 1 = commit.limitation === key.limitation ? 1 : 0;
  return {
    comparison,
    numbers,
    headline,
    limitation,
    total: comparison + numbers + headline + limitation,
  };
}

function eachGroupWinner(table: Cells, levelIds: readonly string[]): "A" | "B" | null {
  let winner: "A" | "B" | null = null;
  for (const id of levelIds) {
    const a = table.A[id];
    const b = table.B[id];
    if (!a || !b) return null;
    const cmp = cmpRate(a.passes, a.size, b.passes, b.size);
    if (cmp === 0) return null;
    const lead = cmp > 0 ? "A" : "B";
    if (winner && winner !== lead) return null;
    winner = lead;
  }
  return winner;
}

function pooledWinner(table: Cells): "A" | "B" | "tie" {
  const cmp = cmpRate(overall(table, "A").passes, overall(table, "A").size, overall(table, "B").passes, overall(table, "B").size);
  if (cmp === 0) return "tie";
  return cmp > 0 ? "A" : "B";
}

/** The two descriptive headlines that the filed counts actually support. */
export function trueHeadlines(spec: PrivateCase, table: Cells): [string, string] {
  const each = eachGroupWinner(table, spec.levels.map((level) => level.id));
  const pooled = pooledWinner(table);
  const eachLine = headlineLabel(each === "B" ? 3 : 2, spec.metric);
  const pooledLine = headlineLabel(pooled === "A" ? 0 : 1, spec.metric);
  return [eachLine, pooledLine];
}
