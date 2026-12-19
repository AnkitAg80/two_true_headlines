import { describe, expect, it } from "vitest";
import {
  checkGoal,
  EVIDENCE_OPTION_LENGTH,
  EVIDENCE_OPTIONS,
  EngineError,
  renderOptions,
  type AnswerKey,
  type BuildCase,
  type Case,
  type Cells,
  type FixedCase,
  type RenderedOptions,
} from "../src/index";
import {
  cellsFromMainPair,
  fixedCountCase,
  fixedReversalCase,
  FIXED_LEVELS,
  mainCase,
  mainStateFromPair,
} from "./fixtures";

const EXPECTED_EVIDENCE = [
  "Observed results cannot establish a benefit for an individual.",
  "Different group sizes change the weights in the pooled result.",
  "Splitting after assignment can compromise the fair comparison.",
  "The recorded totals answer this descriptive question directly.",
] as const;

function codeOf(fn: () => unknown): string {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(EngineError);
    return (error as EngineError).code;
  }
  throw new Error("expected function to throw EngineError");
}

function fixedWith(table: Cells): FixedCase {
  return { ...fixedReversalCase, levels: FIXED_LEVELS, table };
}

describe("E10 generated options and scored-table validation", () => {
  it("renders the four rate templates and four fixed evidence labels in canonical order", () => {
    const options = renderOptions(mainCase);
    expect(options.headlineOptions).toEqual([
      "A had the higher pass rate when combined.",
      "B had the higher pass rate when combined.",
      "A had the higher pass rate in each group.",
      "B had the higher pass rate in each group.",
    ]);
    expect(options.evidenceOptions).toEqual(EXPECTED_EVIDENCE);
    expect(EVIDENCE_OPTIONS).toEqual(EXPECTED_EVIDENCE);
    expect(EVIDENCE_OPTION_LENGTH).toBe(62);

    // Frozen labels: each is exactly 62 characters and the list is four distinct items.
    for (const label of EXPECTED_EVIDENCE) expect(label.length).toBe(62);
    for (const label of EVIDENCE_OPTIONS) expect(label.length).toBe(EVIDENCE_OPTION_LENGTH);
    expect(new Set(EVIDENCE_OPTIONS).size).toBe(4);
    expect(new Set(options.headlineOptions).size).toBe(4);
  });

  it("is independent of the answer key, analysis hints, story text and program display names", () => {
    const baseline = renderOptions(mainCase);
    const keys: AnswerKey[] = [
      { comparison: "by_level", numbers: ["A.fnd", "B.fnd"], headline: 2, limitation: 0 },
      { comparison: "overall", numbers: ["A.adv", "B.adv"], headline: 0, limitation: 3 },
      { comparison: "overall", numbers: ["B.fnd", "A.fnd"], headline: 3, limitation: 2 },
      { comparison: "by_level", numbers: ["A.adv", "B.adv"], headline: 1, limitation: 1 },
      { comparison: "by_level", numbers: ["B.fnd", "A.fnd"], headline: 0, limitation: 3 },
    ];

    for (const answerKey of keys) {
      expect(renderOptions({ ...mainCase, answerKey })).toEqual(baseline);
    }

    const mutated: BuildCase = {
      ...mainCase,
      analysis: { misplaced: true, misleading_headline_ids: [0, 1, 2, 3] } as unknown as BuildCase["analysis"],
      story: {
        outlet: "Totally Different Paper",
        draftHeadline: "Another draft headline entirely",
        context: "Different context text.",
      },
      programs: { A: "Zebras", B: "Yaks" },
    };
    const mutatedOptions = renderOptions(mutated);
    expect(mutatedOptions).toEqual(baseline);

    // Display names never leak into option text; single-letter table aliases map the programs.
    for (const label of mutatedOptions.headlineOptions) {
      expect(label).toMatch(/^[AB] had the higher /);
      expect(label).not.toContain("Zebras");
      expect(label).not.toContain("Yaks");
      expect(label).not.toContain("Centre A");
      expect(label).not.toContain("Centre B");
      expect(label).not.toContain("%");
      expect(label).not.toMatch(/[0-9]/);
    }
    for (const label of mutatedOptions.evidenceOptions) {
      expect(label).not.toContain("Zebras");
      expect(label).not.toContain("Centre");
      expect(label).not.toMatch(/[0-9%]/);
    }
  });

  it("uses the metric phrase consistently for count and rate questions", () => {
    const rateOptions = renderOptions(mainCase);
    expect(rateOptions.headlineOptions).toEqual([
      "A had the higher pass rate when combined.",
      "B had the higher pass rate when combined.",
      "A had the higher pass rate in each group.",
      "B had the higher pass rate in each group.",
    ]);

    const countOptions = renderOptions(fixedCountCase);
    expect(fixedCountCase.commit.metric_kind).toBe("count");
    expect(countOptions.headlineOptions).toEqual([
      "A had the higher made free-throw total when combined.",
      "B had the higher made free-throw total when combined.",
      "A had the higher made free-throw total in each group.",
      "B had the higher made free-throw total in each group.",
    ]);
    // Count and rate share identical templates and evidence labels.
    expect(countOptions.evidenceOptions).toEqual(rateOptions.evidenceOptions);

    const countBuild: BuildCase = {
      ...mainCase,
      commit: { ...mainCase.commit, metric: "labs completed", metric_kind: "count" },
    };
    const rateBuild: BuildCase = {
      ...mainCase,
      commit: { ...mainCase.commit, metric: "lab completion rate", metric_kind: "rate" },
    };
    expect(renderOptions(countBuild).headlineOptions).toEqual([
      "A had the higher labs completed when combined.",
      "B had the higher labs completed when combined.",
      "A had the higher labs completed in each group.",
      "B had the higher labs completed in each group.",
    ]);
    expect(renderOptions(rateBuild).headlineOptions).toEqual([
      "A had the higher lab completion rate when combined.",
      "B had the higher lab completion rate when combined.",
      "A had the higher lab completion rate in each group.",
      "B had the higher lab completion rate in each group.",
    ]);

    // Per-list distinctness survives unusual metric phrases.
    const options = renderOptions(rateBuild);
    expect(new Set(options.headlineOptions).size).toBe(4);
    expect(options.evidenceOptions).toEqual(rateOptions.evidenceOptions);
  });

  it("keeps the same four labels through legal swaps across winning states", () => {
    const baseline = renderOptions(mainCase);
    let accepted = 0;

    // Start state and all 11 strict win states produce identical labels.
    for (let a = 0; a <= 10; a += 1) {
      for (let b = 27; b <= 37; b += 1) {
        const state = mainStateFromPair(a, b);
        const goal = checkGoal(state, mainCase.goal);
        const isStart = a === 7 && b === 30;
        if (!goal.met && !isStart) continue;
        const variant: BuildCase = { ...mainCase, start: cellsFromMainPair(a, b) };
        const options: RenderedOptions = renderOptions(variant);
        expect(options).toEqual(baseline);
        accepted += 1;
      }
    }
    expect(accepted).toBe(12);

    // The worked control endpoint is one of those rendered states.
    const control: BuildCase = {
      ...mainCase,
      start: mainCase.controlEnd as Cells,
    };
    expect(renderOptions(control)).toEqual(baseline);
    expect(renderOptions(fixedReversalCase).headlineOptions).toEqual([
      "A had the higher survival rate when combined.",
      "B had the higher survival rate when combined.",
      "A had the higher survival rate in each group.",
      "B had the higher survival rate in each group.",
    ]);
  });

  it("rejects mixed group winners on build and fixed scored tables", () => {
    const mixed: Cells = {
      A: { mild: { size: 100, passes: 90 }, severe: { size: 100, passes: 10 } },
      B: { mild: { size: 100, passes: 50 }, severe: { size: 100, passes: 50 } },
    };
    expect(codeOf(() => renderOptions(fixedWith(mixed)))).toBe("mixed_winners");

    const mixedBuild: BuildCase = { ...mainCase, start: mixed };
    expect(codeOf(() => renderOptions(mixedBuild))).toBe("mixed_winners");

    const mixedThree: BuildCase = {
      ...mainCase,
      start: {
        A: {
          adv: { size: 10, passes: 9 },
          fnd: { size: 40, passes: 10 },
        },
        B: {
          adv: { size: 40, passes: 10 },
          fnd: { size: 10, passes: 9 },
        },
      },
    };
    expect(codeOf(() => renderOptions(mixedThree))).toBe("mixed_winners");

    // A tie in any scored group is also rejected.
    const tiedGroup: Cells = {
      A: { mild: { size: 100, passes: 50 }, severe: { size: 100, passes: 60 } },
      B: { mild: { size: 100, passes: 50 }, severe: { size: 100, passes: 10 } },
    };
    expect(codeOf(() => renderOptions(fixedWith(tiedGroup)))).toBe("mixed_winners");

    // Same strict group winner (A) in both groups, but pooled rates tie at 58/100.
    const tiedOverall: Cells = {
      A: { mild: { size: 20, passes: 18 }, severe: { size: 80, passes: 40 } },
      B: { mild: { size: 80, passes: 50 }, severe: { size: 20, passes: 8 } },
    };
    const tiedOverallCase = fixedWith(tiedOverall);
    expect(codeOf(() => renderOptions(tiedOverallCase))).toBe("mixed_winners");
  });

  it("rejects rendered metrics with figures, percentages or invalid kinds", () => {
    const badMetrics = ["pass rate 74%", "74% pass rate", "rate 0.74", "grade 5 pass rate", "%", "   "];
    for (const metric of badMetrics) {
      const bad: Case = { ...mainCase, commit: { ...mainCase.commit, metric } };
      expect(codeOf(() => renderOptions(bad))).toBe("invalid_metric");
    }

    const numberMetric = {
      ...mainCase,
      commit: { ...mainCase.commit, metric: 74 },
    } as unknown as Case;
    expect(codeOf(() => renderOptions(numberMetric))).toBe("invalid_metric");

    const badKind = {
      ...mainCase,
      commit: { ...mainCase.commit, metric_kind: "percentage" },
    } as unknown as Case;
    expect(codeOf(() => renderOptions(badKind))).toBe("invalid_commit_config");
  });
});
