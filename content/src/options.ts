import type { CaseRecord } from "./types.js";

export const LIMITATIONS = [
  "Observed results cannot establish a benefit for an individual.",
  "Different group sizes change the weights in the pooled result.",
  "Splitting after assignment can compromise the fair comparison.",
  "The recorded totals answer this descriptive question directly.",
] as const;

export const RATIONALE_INDEX = {
  individual_observational: 0,
  composition_weights: 1,
  post_assignment_split: 2,
  direct_descriptive: 3,
} as const;

export function headlines(metric: string): [string, string, string, string] {
  return [
    `A had the higher ${metric} when combined.`,
    `B had the higher ${metric} when combined.`,
    `A had the higher ${metric} in each group.`,
    `B had the higher ${metric} in each group.`,
  ];
}

export function hasDigit(text: string): boolean {
  return /\d/.test(text);
}

export function tokens(text: string): Set<string> {
  return new Set(text.toLowerCase().match(/[a-z0-9]+/g) ?? []);
}

export function distinctOverlap(option: string, context: string): number {
  const bag = tokens(context);
  let n = 0;
  for (const word of tokens(option)) if (bag.has(word)) n += 1;
  return n;
}

export function visibleQuestion(item: CaseRecord): string {
  return item.commit.question;
}

export function visibleClaim(item: CaseRecord): string {
  return `${item.commit.question} ${item.commit.claimToEvaluate}`;
}

export function visibleStory(item: CaseRecord): string {
  return `${item.story.draftHeadline} ${item.story.context} ${item.commit.question} ${item.commit.claimToEvaluate}`;
}
