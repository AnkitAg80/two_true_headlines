import type { Comparison } from "./types";

export const LIMITATIONS: readonly [string, string, string, string] = [
  "Observed results cannot establish a benefit for an individual.",
  "Different group sizes change the weights in the pooled result.",
  "Splitting after assignment can compromise the fair comparison.",
  "The recorded totals answer this descriptive question directly.",
];

export function headlineLabel(index: 0 | 1 | 2 | 3, metric: string): string {
  const who = index % 2 === 0 ? "A" : "B";
  const scope = index < 2 ? "when combined" : "in each group";
  return `${who} had the higher ${metric} ${scope}.`;
}

export function headlineIndex(index: number): 0 | 1 | 2 | 3 {
  if (index === 0 || index === 1 || index === 2 || index === 3) return index;
  throw new Error("headline index out of range");
}

export const COMPARISON_CHOICES: readonly { value: Comparison; label: string }[] = [
  { value: "overall", label: "Overall" },
  { value: "by_level", label: "By group" },
];
