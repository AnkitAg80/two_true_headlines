import type { AnswerKey, Commit, CommitScore } from "./types";
import { isPlainObject, parseNumbersPair } from "./validation";

function scoreIndex(value: unknown, key: unknown): 0 | 1 {
  if (!Number.isInteger(value) || !Number.isInteger(key)) return 0;
  if (typeof value !== "number" || typeof key !== "number") return 0;
  if (value < 0 || value > 3 || key < 0 || key > 3) return 0;
  return value === key ? 1 : 0;
}

function sortedPair(pair: readonly [string, string]): string {
  return pair[0] < pair[1] ? `${pair[0]}|${pair[1]}` : `${pair[1]}|${pair[0]}`;
}

/**
 * Deterministic four-item grader. The caller checks references against the
 * authoritative table first. Numbers are compared as an unordered set of
 * two distinct cells on one row, so reversed order still matches.
 */
export function scoreCommit(commit: Commit, answerKey: AnswerKey): CommitScore {
  const candidate = commit as Partial<Commit>;

  const comparison = candidate.comparison === answerKey.comparison ? 1 : 0;

  const submittedNumbers = parseNumbersPair(candidate.numbers);
  const keyNumbers = parseNumbersPair(answerKey.numbers);
  const numbers =
    submittedNumbers && keyNumbers && sortedPair(submittedNumbers) === sortedPair(keyNumbers)
      ? 1
      : 0;

  const headline = scoreIndex(candidate.headline, answerKey.headline);
  const limitation = scoreIndex(candidate.limitation, answerKey.limitation);

  return {
    comparison,
    numbers,
    headline,
    limitation,
    total: comparison + numbers + headline + limitation,
  };
}

export type CommitInputResult =
  | { ok: true; commit: Commit }
  | { ok: false; errors: readonly string[] };

/**
 * Strict request-boundary validator. Rejects extra fields, free text in
 * numeric slots, duplicate references, mixed rows and out-of-range indices.
 */
export function validateCommitInput(value: unknown): CommitInputResult {
  const errors: string[] = [];

  if (!isPlainObject(value)) {
    return { ok: false, errors: ["commit must be an object"] };
  }

  const keys = Object.keys(value).sort();
  if (keys.length !== 4 || keys.join(",") !== "comparison,headline,limitation,numbers") {
    return { ok: false, errors: ["commit must contain exactly comparison, numbers, headline, limitation"] };
  }

  if (value.comparison !== "overall" && value.comparison !== "by_level") {
    errors.push("comparison must be overall or by_level");
  }

  const numbers = parseNumbersPair(value.numbers);
  if (!numbers) {
    errors.push("numbers must be two distinct cell references for one row");
  }

  if (!Number.isInteger(value.headline) || typeof value.headline !== "number" || value.headline < 0 || value.headline > 3) {
    errors.push("headline must be an integer from 0 through 3");
  }

  if (!Number.isInteger(value.limitation) || typeof value.limitation !== "number" || value.limitation < 0 || value.limitation > 3) {
    errors.push("limitation must be an integer from 0 through 3");
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    commit: {
      comparison: value.comparison as Commit["comparison"],
      numbers: numbers as readonly [string, string],
      headline: value.headline as number,
      limitation: value.limitation as number,
    },
  };
}
