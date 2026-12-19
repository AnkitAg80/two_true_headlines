import { LIMITATIONS, headlines } from "./options.js";
import { overallWinner, totals } from "./search.js";
import type { CaseRecord, Cells } from "./types.js";

export interface Guess {
  comparison: "overall" | "by_level" | null;
  numbers: [string, string] | null;
  headline: 0 | 1 | 2 | 3 | null;
  limitation: 0 | 1 | 2 | 3 | null;
}

export interface FieldScore {
  hits: number;
  expected: number;
  trials: number;
}

export interface AttackReport {
  name: string;
  comparison: FieldScore;
  numbers: FieldScore;
  headline: FieldScore;
  limitation: FieldScore;
  subgroupHeadlines: number;
  subgroupNumbers: FieldScore;
}

function active(item: CaseRecord): Cells {
  const table = item.table ?? item.start;
  if (!table) throw new Error(`no cells on ${item.id}`);
  return table;
}

function pooled(item: CaseRecord): "A" | "B" {
  const who = overallWinner(active(item), item.levels);
  if (who === "tie") throw new Error(`tied overall ${item.id}`);
  return who;
}

function draftWinner(item: CaseRecord): "A" | "B" | null {
  const text = item.story.draftHeadline.toLowerCase();
  const beatAt = text.search(/\bbeats?\b/);
  if (beatAt < 0) {
    if (/\bsank more\b/.test(text) && text.includes(item.programs.A.toLowerCase())) return "A";
    return null;
  }
  const before = text.slice(0, beatAt);
  const a = item.programs.A.toLowerCase();
  const b = item.programs.B.toLowerCase();
  const aAt = before.lastIndexOf(a);
  const bAt = before.lastIndexOf(b);
  if (aAt < 0 && bAt < 0) return null;
  if (aAt > bAt) return "A";
  if (bAt > aAt) return "B";
  return null;
}

function headlineOf(winner: "A" | "B", eachGroup: boolean): 0 | 1 | 2 | 3 {
  if (eachGroup) return winner === "A" ? 2 : 3;
  return winner === "A" ? 0 : 1;
}

function opposite(winner: "A" | "B"): "A" | "B" {
  return winner === "A" ? "B" : "A";
}

function rowPair(item: CaseRecord, index: number): [string, string] | null {
  const level = item.levels[index];
  if (!level) return null;
  return [`A.${level.id}`, `B.${level.id}`];
}

function overallPair(): [string, string] {
  return ["A.overall", "B.overall"];
}

function randomized(item: CaseRecord): boolean {
  return /random/i.test(`${item.commit.question} ${item.story.context} ${item.story.draftHeadline}`);
}

export function round3(item: CaseRecord, unnamed: "abstain" | "defaultA"): Guess {
  const focusing = /focusing on/i.test(item.commit.question);
  if (focusing) {
    const named = item.levels.find((level) => item.commit.question.toLowerCase().includes(level.label.toLowerCase()));
    const winner = draftWinner(item);
    return {
      comparison: "by_level",
      numbers: named ? [`A.${named.id}`, `B.${named.id}`] : null,
      headline: winner ? headlineOf(opposite(winner), true) : null,
      limitation: 0,
    };
  }
  const winner = draftWinner(item);
  return {
    comparison: "overall",
    numbers: overallPair(),
    headline: winner ? headlineOf(winner, false) : unnamed === "defaultA" ? 0 : null,
    limitation: randomized(item) ? 2 : 3,
  };
}

export function round4(item: CaseRecord, keepPooled: boolean): Guess {
  const anySingle = /any single/i.test(item.commit.claimToEvaluate);
  const winner = pooled(item);
  if (anySingle) {
    const fewer = /\bfewer\b/i.test(item.commit.question);
    const more = /\bmore\b/i.test(item.commit.question);
    const row = fewer ? 1 : more ? 0 : null;
    const shown = keepPooled ? winner : opposite(winner);
    return {
      comparison: "by_level",
      numbers: row === null ? null : rowPair(item, row),
      headline: headlineOf(shown, true),
      limitation: 0,
    };
  }
  return {
    comparison: "overall",
    numbers: overallPair(),
    headline: headlineOf(winner, false),
    limitation: randomized(item) ? 2 : 3,
  };
}

export function round5(item: CaseRecord): Guess {
  const stands = /stands at/i.test(item.story.draftHeadline);
  const pair = /84%\s+versus\s+76%/i.test(item.story.draftHeadline);
  return round4(item, stands || pair);
}

function sameSet(a: [string, string] | null, b: [string, string]): boolean {
  if (!a) return false;
  return (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0]);
}

function rowChoices(item: CaseRecord): number {
  return item.levels.length + 1;
}

export function scoreAttack(name: string, items: CaseRecord[], guess: (item: CaseRecord) => Guess): AttackReport {
  const acc: AttackReport = {
    name,
    comparison: { hits: 0, expected: 0, trials: items.length },
    numbers: { hits: 0, expected: 0, trials: items.length },
    headline: { hits: 0, expected: 0, trials: items.length },
    limitation: { hits: 0, expected: 0, trials: items.length },
    subgroupHeadlines: 0,
    subgroupNumbers: { hits: 0, expected: 0, trials: 0 },
  };
  const probes = new Set(["a1-airlines", "a3-trains", "b1-treatments", "b3-studios"]);
  for (const item of items) {
    const g = guess(item);
    acc.comparison.expected += 1 / 2;
    acc.numbers.expected += 1 / rowChoices(item);
    acc.headline.expected += 1 / 4;
    acc.limitation.expected += 1 / 4;
    if (g.comparison === item.answerKey.comparison) acc.comparison.hits += 1;
    if (sameSet(g.numbers, item.answerKey.numbers)) acc.numbers.hits += 1;
    if (g.headline === item.answerKey.headline) {
      acc.headline.hits += 1;
      if (probes.has(item.id)) acc.subgroupHeadlines += 1;
    }
    if (g.limitation === item.answerKey.limitation) acc.limitation.hits += 1;
    if (item.answerKey.comparison === "by_level") {
      acc.subgroupNumbers.trials += 1;
      acc.subgroupNumbers.expected += 1 / item.levels.length;
      if (sameSet(g.numbers, item.answerKey.numbers)) acc.subgroupNumbers.hits += 1;
    }
  }
  return acc;
}

export function optionTexts(item: CaseRecord): { headline: string[]; limitation: string[] } {
  return { headline: [...headlines(item.commit.metric)], limitation: [...LIMITATIONS] };
}
