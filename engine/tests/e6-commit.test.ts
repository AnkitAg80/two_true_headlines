import { describe, expect, it } from "vitest";
import {
  scoreCommit,
  validateCommitInput,
  type AnswerKey,
  type Commit,
} from "../src/index";
import { mainCase } from "./fixtures";

const key: AnswerKey = mainCase.answerKey;

function popcount(mask: number): number {
  let count = 0;
  for (let bit = 0; bit < 4; bit += 1) {
    if ((mask & (1 << bit)) !== 0) count += 1;
  }
  return count;
}

describe("E6 deterministic commit grading", () => {
  it("exercises all 16 correct/incorrect item combinations with totals 0-4", () => {
    let sawZero = false;
    let sawFour = false;

    for (let mask = 0; mask < 16; mask += 1) {
      const correctComparison = (mask & 1) !== 0;
      const correctNumbers = (mask & 2) !== 0;
      const correctHeadline = (mask & 4) !== 0;
      const correctLimitation = (mask & 8) !== 0;

      const commit: Commit = {
        comparison: correctComparison ? "by_level" : "overall",
        numbers: correctNumbers ? ["A.fnd", "B.fnd"] : ["A.adv", "B.adv"],
        headline: correctHeadline ? 2 : 0,
        limitation: correctLimitation ? 0 : 3,
      };

      const score = scoreCommit(commit, key);
      expect(score.comparison).toBe(correctComparison ? 1 : 0);
      expect(score.numbers).toBe(correctNumbers ? 1 : 0);
      expect(score.headline).toBe(correctHeadline ? 1 : 0);
      expect(score.limitation).toBe(correctLimitation ? 1 : 0);
      expect(score.total).toBe(popcount(mask));
      expect(score.total).toBe(score.comparison + score.numbers + score.headline + score.limitation);
      expect(score.total).toBeGreaterThanOrEqual(0);
      expect(score.total).toBeLessThanOrEqual(4);

      if (score.total === 0) sawZero = true;
      if (score.total === 4) sawFour = true;
    }

    expect(sawZero).toBe(true);
    expect(sawFour).toBe(true);
  });

  it("compares numbers as an unordered set, including reversed reference order", () => {
    const score = scoreCommit(
      {
        comparison: "by_level",
        numbers: ["B.fnd", "A.fnd"],
        headline: 2,
        limitation: 0,
      },
      key,
    );
    expect(score).toEqual({ comparison: 1, numbers: 1, headline: 1, limitation: 1, total: 4 });
  });

  it("rejects invalid indices without throwing", () => {
    const invalid = [-1, 4, 1.5, Number.NaN, Number.POSITIVE_INFINITY, "2", null, undefined];

    for (const bad of invalid) {
      const commit = {
        comparison: "by_level",
        numbers: ["A.fnd", "B.fnd"],
        headline: bad,
        limitation: 0,
      } as unknown as Commit;
      const score = scoreCommit(commit, key);
      expect(score.headline).toBe(0);
      expect(score.limitation).toBe(1);
      expect(score.total).toBe(3);
    }

    for (const bad of invalid) {
      const commit = {
        comparison: "by_level",
        numbers: ["A.fnd", "B.fnd"],
        headline: 2,
        limitation: bad,
      } as unknown as Commit;
      const score = scoreCommit(commit, key);
      expect(score.headline).toBe(1);
      expect(score.limitation).toBe(0);
      expect(score.total).toBe(3);
    }
  });

  it("rejects duplicate references, mixed pairs and wrong rows", () => {
    const cases: Array<readonly [string, string]> = [
      ["A.fnd", "A.fnd"],
      ["A.fnd", "B.adv"],
      ["A.adv", "B.fnd"],
      ["A.fnd", "A.adv"],
      ["A.overall", "B.overall"],
      ["A.fnd", "B.fnd.extra"],
    ];

    for (const numbers of cases) {
      const score = scoreCommit(
        {
          comparison: "by_level",
          numbers: numbers as readonly [string, string],
          headline: 2,
          limitation: 0,
        },
        key,
      );
      expect(score.numbers).toBe(0);
      expect(score.total).toBe(3);
    }
  });

  it("scores missing fields as zero for the missing items", () => {
    const missingHeadline = {
      comparison: "by_level",
      numbers: ["A.fnd", "B.fnd"],
      limitation: 0,
    } as unknown as Commit;
    expect(scoreCommit(missingHeadline, key)).toEqual({
      comparison: 1,
      numbers: 1,
      headline: 0,
      limitation: 1,
      total: 3,
    });

    const empty = {} as unknown as Commit;
    expect(scoreCommit(empty, key)).toEqual({
      comparison: 0,
      numbers: 0,
      headline: 0,
      limitation: 0,
      total: 0,
    });
  });

  it("rejects free text, extra fields and malformed pairs at the boundary", () => {
    const valid = {
      comparison: "by_level",
      numbers: ["A.fnd", "B.fnd"],
      headline: 2,
      limitation: 0,
    };

    const accepted = validateCommitInput(valid);
    expect(accepted.ok).toBe(true);
    if (accepted.ok) expect(accepted.commit).toEqual(valid);

    const reversed = validateCommitInput({ ...valid, numbers: ["B.fnd", "A.fnd"] });
    expect(reversed.ok).toBe(true);

    const badInputs: unknown[] = [
      null,
      [],
      "commit",
      { ...valid, headline: "2" },
      { ...valid, limitation: "0" },
      { ...valid, comparison: "by group" },
      { ...valid, note: "free text" },
      { ...valid, score: 4 },
      { ...valid, numbers: ["A.fnd", "A.fnd"] },
      { ...valid, numbers: ["A.fnd", "B.adv"] },
      { ...valid, numbers: ["A.fnd", "B.fnd", "A.overall"] },
      { ...valid, numbers: ["A.fnd"] },
      { ...valid, numbers: "A.fnd,B.fnd" },
      { ...valid, headline: 4 },
      { ...valid, limitation: -1 },
      { comparison: "by_level", numbers: ["A.fnd", "B.fnd"], headline: 2 },
    ];

    for (const input of badInputs) {
      const result = validateCommitInput(input);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.errors.length).toBeGreaterThan(0);
    }
  });
});
