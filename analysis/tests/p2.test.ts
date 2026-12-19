import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  analyzeCsv,
  bootstrapDiffMeansCi,
  bootstrapMeanCi,
  checkReturnBooking,
  DEFAULT_RESAMPLES,
  DEFAULT_SEED,
  ENROLLMENT_HEADERS,
  EXPORT_HEADERS,
  formatFracExact,
  frac,
  gteFrac,
  lteFrac,
  renderReportMarkdown,
  serializeReport,
  type Frac,
} from "../src/index.js";

const FIXTURES_DIR = resolve(import.meta.dirname, "..", "fixtures");
const TOY_EXPORT = readFileSync(resolve(FIXTURES_DIR, "toy.csv"), "utf8");
const TOY_ENROLLMENT = readFileSync(resolve(FIXTURES_DIR, "toy_enrollment.csv"), "utf8");
const TOY_EXPECTED = JSON.parse(
  readFileSync(resolve(FIXTURES_DIR, "toy_expected.json"), "utf8"),
) as Record<string, any>;

function fStr(value: Frac | null): string | null {
  return value === null ? null : formatFracExact(value);
}

interface SynthParticipantSpec {
  id: string;
  condition: "editor" | "worked_example";
  formOrder: "A_B" | "B_A";
  status?: "complete" | "delayed_missing" | "waiting" | "incomplete";
  preRevOk?: { nums: boolean; hl: boolean };
  postRevOk?: { nums: boolean; hl: boolean };
  preSubOk?: { nums: boolean; hl: boolean };
  postSubOk?: { nums: boolean; hl: boolean };
  preFa?: boolean;
  postFa?: boolean;
  mainSeconds?: number;
  hoursSincePost?: number;
}

const SNAPSHOT = "2026-12-27T23:45:00.000Z";

function buildSynthDataset(specs: readonly SynthParticipantSpec[]): {
  exportCsv: string;
  enrollmentCsv: string;
} {
  const enrRows: string[] = [ENROLLMENT_HEADERS.join(",")];
  const expRows: string[] = [EXPORT_HEADERS.join(",")];

  const makeRow = (
    p: SynthParticipantSpec,
    phase: "pre" | "practice" | "post" | "delayed",
    formId: "" | "A" | "B" | "D",
    caseId: string,
    key: { comp: "overall" | "by_level"; nums: string; hl: number; lim: number },
    flags: { rev: 0 | 1; oc: 0 | 1; med: 0 | 1; faElig: boolean },
    choice: { comp: "overall" | "by_level"; nums: string; hl: number; lim: number },
    opts: { opened?: 0 | 1 | ""; seconds?: number; hours?: number } = {},
  ): string => {
    const sc = choice.comp === key.comp ? 1 : 0;
    const sn = choice.nums === key.nums ? 1 : 0;
    const sh = choice.hl === key.hl ? 1 : 0;
    const sl = choice.lim === key.lim ? 1 : 0;
    const total = sc + sn + sh + sl;
    const fa = flags.faElig ? (choice.comp === "by_level" || choice.hl !== key.hl ? "1" : "0") : "";
    const opened = phase === "practice" && opts.opened === "" ? "" : String(opts.opened ?? 1);
    const secs = String(opts.seconds ?? 60);
    const hrs = phase === "delayed" ? String(opts.hours ?? 48) : "";
    return [
      p.id,
      p.condition,
      p.formOrder,
      "0.4.2",
      "1",
      phase,
      formId,
      caseId,
      choice.comp,
      choice.nums,
      String(choice.hl),
      String(choice.lim),
      String(sc),
      String(sn),
      String(sh),
      String(sl),
      String(total),
      String(flags.rev),
      String(flags.oc),
      String(flags.med),
      fa,
      opened,
      secs,
      "",
      "",
      "",
      "",
      "",
      "0",
      hrs,
    ].join(",");
  };

  for (let i = 0; i < specs.length; i += 1) {
    const p = specs[i]!;
    const status = p.status ?? "delayed_missing";
    const postDone = "2026-12-20T16:00:00.000Z";
    const delayedDone = status === "complete" ? "2026-12-22T18:00:00.000Z" : "";
    const deadline = "2026-12-20T15:10:00.000Z";

    if (status === "incomplete") {
      enrRows.push(
        [p.id, p.condition, p.formOrder, "0.4.2", "1", SNAPSHOT, "incomplete", deadline, SNAPSHOT, "core_incomplete", "", "", "0"].join(","),
      );
      continue;
    }

    const preForm = p.formOrder === "A_B" ? "A" : "B";
    const postForm = p.formOrder === "A_B" ? "B" : "A";
    const revA = { comp: "by_level" as const, nums: "A.clear|B.clear", hl: 2, lim: 0, wrongN: "A.storm|B.storm", wrongH: 3 };
    const revB = { comp: "by_level" as const, nums: "A.low|B.low", hl: 3, lim: 0, wrongN: "A.high|B.high", wrongH: 2 };
    const ovA = { comp: "overall" as const, nums: "A.overall|B.overall", hl: 0, lim: 3, wrongH: 1 };
    const ovB = { comp: "overall" as const, nums: "A.overall|B.overall", hl: 1, lim: 3, wrongH: 0 };
    const subA = { comp: "by_level" as const, nums: "A.local|B.local", hl: 3, lim: 0, wrongN: "A.express|B.express", wrongH: 2 };
    const subB = { comp: "by_level" as const, nums: "A.evening|B.evening", hl: 2, lim: 0, wrongN: "A.morning|B.morning", wrongH: 3 };

    const preR = preForm === "A" ? revA : revB;
    const preO = preForm === "A" ? ovA : ovB;
    const preS = preForm === "A" ? subA : subB;
    const postR = postForm === "A" ? revA : revB;
    const postO = postForm === "A" ? ovA : ovB;
    const postS = postForm === "A" ? subA : subB;

    const preRev = p.preRevOk ?? { nums: false, hl: false };
    const postRev = p.postRevOk ?? { nums: true, hl: true };
    const preSub = p.preSubOk ?? { nums: false, hl: false };
    const postSub = p.postSubOk ?? { nums: true, hl: true };

    expRows.push(
      makeRow(p, "pre", preForm, preForm === "A" ? "a1-airlines" : "b1-treatments", preR, { rev: 1, oc: 0, med: 0, faElig: false }, {
        comp: preR.comp,
        nums: preRev.nums ? preR.nums : preR.wrongN,
        hl: preRev.hl ? preR.hl : preR.wrongH,
        lim: preR.lim,
      }),
    );
    expRows.push(
      makeRow(p, "pre", preForm, preForm === "A" ? "a2-couriers" : "b2-courses", preO, { rev: 0, oc: 1, med: 0, faElig: true }, {
        comp: p.preFa ? "by_level" : "overall",
        nums: preO.nums,
        hl: p.preFa ? preO.wrongH : preO.hl,
        lim: preO.lim,
      }),
    );
    expRows.push(
      makeRow(p, "pre", preForm, preForm === "A" ? "a3-trains" : "b3-studios", preS, { rev: 0, oc: 0, med: 0, faElig: false }, {
        comp: preS.comp,
        nums: preSub.nums ? preS.nums : preS.wrongN,
        hl: preSub.hl ? preS.hl : preS.wrongH,
        lim: preS.lim,
      }),
    );

    expRows.push(makeRow(p, "practice", "", "main-coaching", { comp: "by_level", nums: "A.fnd|B.fnd", hl: 2, lim: 0 }, { rev: 1, oc: 0, med: 0, faElig: false }, { comp: "by_level", nums: "A.fnd|B.fnd", hl: 2, lim: 0 }, { seconds: p.mainSeconds ?? 600 }));
    expRows.push(makeRow(p, "practice", "", "t1-hospitals", { comp: "by_level", nums: "A.mild|B.mild", hl: 2, lim: 0 }, { rev: 1, oc: 0, med: 0, faElig: false }, { comp: "by_level", nums: "A.mild|B.mild", hl: 2, lim: 0 }));
    expRows.push(makeRow(p, "practice", "", "t2-freethrows", { comp: "overall", nums: "A.overall|B.overall", hl: 0, lim: 3 }, { rev: 0, oc: 1, med: 0, faElig: false }, { comp: "overall", nums: "A.overall|B.overall", hl: 0, lim: 3 }));
    expRows.push(makeRow(p, "practice", "", "t3-tutoring", { comp: "overall", nums: "A.overall|B.overall", hl: 0, lim: 2 }, { rev: 0, oc: 0, med: 1, faElig: false }, { comp: "overall", nums: "A.overall|B.overall", hl: 0, lim: 2 }));

    expRows.push(
      makeRow(p, "post", postForm, postForm === "A" ? "a1-airlines" : "b1-treatments", postR, { rev: 1, oc: 0, med: 0, faElig: false }, {
        comp: postR.comp,
        nums: postRev.nums ? postR.nums : postR.wrongN,
        hl: postRev.hl ? postR.hl : postR.wrongH,
        lim: postR.lim,
      }),
    );
    expRows.push(
      makeRow(p, "post", postForm, postForm === "A" ? "a2-couriers" : "b2-courses", postO, { rev: 0, oc: 1, med: 0, faElig: true }, {
        comp: p.postFa ? "by_level" : "overall",
        nums: postO.nums,
        hl: p.postFa ? postO.wrongH : postO.hl,
        lim: postO.lim,
      }),
    );
    expRows.push(
      makeRow(p, "post", postForm, postForm === "A" ? "a3-trains" : "b3-studios", postS, { rev: 0, oc: 0, med: 0, faElig: false }, {
        comp: postS.comp,
        nums: postSub.nums ? postS.nums : postSub.wrongN,
        hl: postSub.hl ? postS.hl : postSub.wrongH,
        lim: postS.lim,
      }),
    );

    let acceptedCount = 10;
    if (status === "complete") {
      acceptedCount = 13;
      const hrs = p.hoursSincePost ?? 48;
      expRows.push(makeRow(p, "delayed", "D", "d1-colleges", { comp: "by_level", nums: "A.hum|B.hum", hl: 3, lim: 0 }, { rev: 1, oc: 0, med: 0, faElig: false }, { comp: "by_level", nums: "A.hum|B.hum", hl: 3, lim: 0 }, { hours: hrs }));
      expRows.push(makeRow(p, "delayed", "D", "d2-assembly", { comp: "overall", nums: "A.overall|B.overall", hl: 0, lim: 3 }, { rev: 0, oc: 1, med: 0, faElig: true }, { comp: "overall", nums: "A.overall|B.overall", hl: 0, lim: 3 }, { hours: hrs }));
      expRows.push(makeRow(p, "delayed", "D", "d3-studyapp", { comp: "overall", nums: "A.overall|B.overall", hl: 0, lim: 2 }, { rev: 0, oc: 0, med: 1, faElig: false }, { comp: "overall", nums: "A.overall|B.overall", hl: 0, lim: 2 }, { hours: hrs }));
    }

    const snapForWaiting = status === "waiting" ? "2026-12-21T16:00:00.000Z" : SNAPSHOT;
    enrRows.push(
      [p.id, p.condition, p.formOrder, "0.4.2", "1", snapForWaiting, status, deadline, "", "", postDone, delayedDone, String(acceptedCount)].join(","),
    );
  }

  return { exportCsv: `${expRows.join("\n")}\n`, enrollmentCsv: `${enrRows.join("\n")}\n` };
}

describe("P2 analysis: toy fixture exact hand-computed verification", () => {
  it("matches every hand-computed metric, primary outcome, and decision flag in toy_expected.json", () => {
    const report = analyzeCsv(TOY_EXPORT, TOY_ENROLLMENT, {
      seed: DEFAULT_SEED,
      resamples: DEFAULT_RESAMPLES,
    });

    expect(report.snapshotAt).toBe(TOY_EXPECTED.snapshotAt);
    expect(report.contentVersion).toBe(TOY_EXPECTED.contentVersion);
    expect(report.protocolVersion).toBe(TOY_EXPECTED.protocolVersion);
    expect(report.totalEnrolled).toBe(TOY_EXPECTED.totalEnrolled);
    expect(report.totalResponses).toBe(TOY_EXPECTED.totalResponses);

    const d = report.decisions;
    const edExp = TOY_EXPECTED.decisions;
    expect(d.primaryOutcome).toBe(edExp.primaryOutcome);
    expect(d.underpoweredCore).toBe(edExp.underpoweredCore);
    expect(d.coreCompletersTotal).toBe(edExp.coreCompletersTotal);
    expect(d.delayedCompletersTotal).toBe(edExp.delayedCompletersTotal);
    expect(d.overallDelayedReturnRate.numerator).toBe(edExp.overallDelayedReturnRate.numerator);
    expect(d.overallDelayedReturnRate.denominator).toBe(edExp.overallDelayedReturnRate.denominator);
    expect(fStr(d.overallDelayedReturnRate.rate)).toBe(edExp.overallDelayedReturnRate.rate);
    expect(d.delayedRetentionUntested).toBe(edExp.delayedRetentionUntested);
    expect(d.noEditorAdvantage).toBe(edExp.noEditorAdvantage);
    expect(fStr(d.editorMinusControlGain)).toBe(edExp.editorMinusControlGain);
    expect(d.noEditorReversalAdvantage).toBe(edExp.noEditorReversalAdvantage);
    expect(fStr(d.editorMinusControlReversalGain)).toBe(edExp.editorMinusControlReversalGain);
    expect(d.learnedBlindSuspicion).toBe(edExp.learnedBlindSuspicion);
    expect(fStr(d.editorFalseAlarmDelta)).toBe(edExp.editorFalseAlarmDelta);
    expect(d.timeOnTaskConfound).toBe(edExp.timeOnTaskConfound);
    expect(d.slowerArm).toBe(edExp.slowerArm);
    expect(fStr(d.timingRatio)).toBe(edExp.timingRatio);
    expect(d.reportMode).toBe(edExp.reportMode);

    for (const armName of ["editor", "worked_example"] as const) {
      const actual = report.arms[armName];
      const exp = TOY_EXPECTED.arms[armName];
      expect(actual.enrolled).toBe(exp.enrolled);
      expect(actual.coreCompleters).toBe(exp.coreCompleters);
      expect(actual.delayedCompleters).toBe(exp.delayedCompleters);
      expect(actual.activePending).toBe(exp.activePending);
      expect(actual.waitingDelayed).toBe(exp.waitingDelayed);
      expect(actual.delayedMissing).toBe(exp.delayedMissing);
      expect(actual.incompleteTotal).toBe(exp.incompleteTotal);
      expect(actual.mainTimeout).toBe(exp.mainTimeout);
      expect(actual.coreIncomplete).toBe(exp.coreIncomplete);
      expect(actual.zeroResponseEnrolled).toBe(exp.zeroResponseEnrolled);
      expect(fStr(actual.delayedReturnRate.rate)).toBe(exp.delayedReturnRate.rate);
      expect(fStr(actual.meanPreSubgroupHn)).toBe(exp.meanPreSubgroupHn);
      expect(fStr(actual.meanPostSubgroupHn)).toBe(exp.meanPostSubgroupHn);
      expect(fStr(actual.meanSubgroupHnGain)).toBe(exp.meanSubgroupHnGain);
      expect(fStr(actual.meanPreSubgroupHeadline)).toBe(exp.meanPreSubgroupHeadline);
      expect(fStr(actual.meanPostSubgroupHeadline)).toBe(exp.meanPostSubgroupHeadline);
      expect(fStr(actual.meanPreSubgroupNumbers)).toBe(exp.meanPreSubgroupNumbers);
      expect(fStr(actual.meanPostSubgroupNumbers)).toBe(exp.meanPostSubgroupNumbers);
      expect(fStr(actual.delayedSubgroupHnMean)).toBe(exp.delayedSubgroupHnMean);
      expect(fStr(actual.meanPreScopeReading)).toBe(exp.meanPreScopeReading);
      expect(fStr(actual.meanPostScopeReading)).toBe(exp.meanPostScopeReading);
      expect(fStr(actual.meanDelayedScopeReading)).toBe(exp.meanDelayedScopeReading);
      expect(fStr(actual.meanPreReversal)).toBe(exp.meanPreReversal);
      expect(fStr(actual.meanPostReversal)).toBe(exp.meanPostReversal);
      expect(fStr(actual.meanReversalGain)).toBe(exp.meanReversalGain);
      expect(fStr(actual.meanPreSubgroupSame)).toBe(exp.meanPreSubgroupSame);
      expect(fStr(actual.meanPostSubgroupSame)).toBe(exp.meanPostSubgroupSame);
      expect(fStr(actual.preFalseAlarmRate.rate)).toBe(exp.preFalseAlarmRate.rate);
      expect(fStr(actual.postFalseAlarmRate.rate)).toBe(exp.postFalseAlarmRate.rate);
      expect(fStr(actual.delayedFalseAlarmRate.rate)).toBe(exp.delayedFalseAlarmRate.rate);
      expect(fStr(actual.falseAlarmPreToPostDelta)).toBe(exp.falseAlarmPreToPostDelta);
      expect(fStr(actual.practiceMediatorMeanScore)).toBe(exp.practiceMediatorMeanScore);
      expect(fStr(actual.practiceMediatorOverallAccuracy.rate)).toBe(exp.practiceMediatorOverallAccuracy.rate);
      expect(fStr(actual.delayedReversalMean)).toBe(exp.delayedReversalMean);
      expect(fStr(actual.delayedMediatorMeanScore)).toBe(exp.delayedMediatorMeanScore);
      expect(fStr(actual.delayedMediatorOverallAccuracy.rate)).toBe(exp.delayedMediatorOverallAccuracy.rate);
      expect(fStr(actual.openedBreakdownPre.rate)).toBe(exp.openedBreakdownPre.rate);
      expect(fStr(actual.openedBreakdownPost.rate)).toBe(exp.openedBreakdownPost.rate);
      expect(fStr(actual.openedBreakdownDelayed.rate)).toBe(exp.openedBreakdownDelayed.rate);
      expect(fStr(actual.meanMainSeconds)).toBe(exp.meanMainSeconds);
    }

    // Constant-gain bootstrap CI on editor reversal gains [2, 2] stays EXACTLY [2, 2]
    expect(fStr(report.arms.editor.reversalGainCi95!.low)).toBe("2");
    expect(fStr(report.arms.editor.reversalGainCi95!.high)).toBe("2");
    expect(report.arms.editor.reversalGainCi95!.resamples).toBe(10_000);

    // Primary gain CI contains the true observed mean difference (3)
    const primaryCi = report.decisions.editorMinusControlGainCi95!;
    expect(lteFrac(primaryCi.low, report.decisions.editorMinusControlGain!)).toBe(true);
    expect(gteFrac(primaryCi.high, report.decisions.editorMinusControlGain!)).toBe(true);

    // Per-participant checks including zero-response S06 and incomplete S03
    for (const [sid, exp] of Object.entries(TOY_EXPECTED.participants) as [string, Record<string, any>][]) {
      const p = report.participants.find((row) => row.sessionId === sid);
      expect(p).toBeDefined();
      for (const [k, v] of Object.entries(exp)) {
        if (k === "hoursSincePost") {
          expect(fStr(p!.hoursSincePost)).toBe(v);
        } else {
          expect((p as Record<string, any>)[k]).toBe(v);
        }
      }
    }

    // Markdown report contains no raw session IDs or raw timestamps and highlights primary outcome
    const md = renderReportMarkdown(report);
    expect(md).toContain("subgroup_scope_headline_numbers");
    expect(md).toContain("P01");
    expect(md).toContain("P06");
    expect(md).not.toContain("S01");
    expect(md).not.toContain("2026-12-20T15:25:00.000Z");

    // JSON serialization round-trips BigInt cleanly
    const jsonText = serializeReport(report);
    expect(() => JSON.parse(jsonText)).not.toThrow();
  });

  it("produces bit-identical intervals for the same seed and contains true gain across arms", () => {
    const r1 = analyzeCsv(TOY_EXPORT, TOY_ENROLLMENT, { seed: 42, resamples: 10_000 });
    const r2 = analyzeCsv(TOY_EXPORT, TOY_ENROLLMENT, { seed: 42, resamples: 10_000 });
    expect(r1.decisions.editorMinusControlGainCi95).toEqual(r2.decisions.editorMinusControlGainCi95);
    expect(r1.arms.editor.subgroupHnGainCi95).toEqual(r2.arms.editor.subgroupHnGainCi95);

    const constantCi = bootstrapMeanCi([frac(2), frac(2), frac(2), frac(2)], 999, 10_000);
    expect(fStr(constantCi!.low)).toBe("2");
    expect(fStr(constantCi!.high)).toBe("2");

    // Equal constant difference: editor +3 vs worked_example +1 => true diff +2
    const diffCi = bootstrapDiffMeansCi([frac(3), frac(3), frac(3)], [frac(1), frac(1), frac(1)], 77, 10_000);
    expect(fStr(diffCi!.low)).toBe("2");
    expect(fStr(diffCi!.high)).toBe("2");
  });
});

describe("P2 decision thresholds (evaluation.md §4 + exact fractions)", () => {
  it("distinguishes 7 vs 8 core completers and 3/8 vs 4/8 (50%) delayed returns", () => {
    const makeEight = (delayedCount: number) =>
      Array.from({ length: 8 }, (_, idx): SynthParticipantSpec => ({
        id: `E${idx + 1}`,
        condition: idx % 2 === 0 ? "editor" : "worked_example",
        formOrder: idx % 4 < 2 ? "A_B" : "B_A",
        status: idx < delayedCount ? "complete" : "delayed_missing",
        preRevOk: { nums: false, hl: false },
        postRevOk: { nums: true, hl: true },
        preSubOk: { nums: false, hl: false },
        postSubOk: { nums: true, hl: true },
      }));

    // 7 completers -> underpoweredCore = true, usability_only
    const ds7 = buildSynthDataset(makeEight(4).slice(0, 7));
    const rep7 = analyzeCsv(ds7.exportCsv, ds7.enrollmentCsv, { resamples: 200 });
    expect(rep7.decisions.underpoweredCore).toBe(true);
    expect(rep7.decisions.reportMode).toBe("usability_only");

    // 8 completers, 3/8 delayed -> immediate_only, delayedRetentionUntested = true
    const ds8_3 = buildSynthDataset(makeEight(3));
    const rep8_3 = analyzeCsv(ds8_3.exportCsv, ds8_3.enrollmentCsv, { resamples: 200 });
    expect(rep8_3.decisions.underpoweredCore).toBe(false);
    expect(rep8_3.decisions.delayedRetentionUntested).toBe(true);
    expect(rep8_3.decisions.reportMode).toBe("immediate_only");

    // 8 completers, 4/8 (exact 50%) delayed -> full, delayedRetentionUntested = false
    const ds8_4 = buildSynthDataset(makeEight(4));
    const rep8_4 = analyzeCsv(ds8_4.exportCsv, ds8_4.enrollmentCsv, { resamples: 200 });
    expect(rep8_4.decisions.underpoweredCore).toBe(false);
    expect(rep8_4.decisions.delayedRetentionUntested).toBe(false);
    expect(rep8_4.decisions.reportMode).toBe("full");

    // Equal mean gains -> noEditorAdvantage = true (both primary and secondary)
    expect(fStr(rep8_4.decisions.editorMinusControlGain)).toBe("0");
    expect(rep8_4.decisions.noEditorAdvantage).toBe(true);
    expect(rep8_4.decisions.noEditorReversalAdvantage).toBe(true);
  });

  it("enforces exact 25 pp false-alarm threshold scoped to editor arm and strict > 40% timing flag", () => {
    // 4 editor completers: 0 pre FA -> 1 post FA = exact +25 pp (+1/4)
    const mk = (editorPreFaCount: number, editorPostFaCount: number, edSec: number, woSec: number, revGainPositive: boolean) => {
      const specs: SynthParticipantSpec[] = [];
      for (let i = 0; i < 4; i += 1) {
        specs.push({
          id: `ED${i}`,
          condition: "editor",
          formOrder: i < 2 ? "A_B" : "B_A",
          preRevOk: revGainPositive ? { nums: false, hl: false } : { nums: true, hl: true },
          postRevOk: { nums: true, hl: true },
          preFa: i < editorPreFaCount,
          postFa: i < editorPostFaCount,
          mainSeconds: edSec,
        });
      }
      specs.push({
        id: "WO0",
        condition: "worked_example",
        formOrder: "A_B",
        preFa: false,
        postFa: true, // control FA must NOT trigger editor learnedBlindSuspicion
        mainSeconds: woSec,
      });
      const ds = buildSynthDataset(specs);
      return analyzeCsv(ds.exportCsv, ds.enrollmentCsv, { resamples: 200 });
    };

    // Exact +25 pp with editor reversal gain > 0 -> TRUE; 840 vs 600 (exact +40%) -> FALSE
    const exact25And40 = mk(0, 1, 840, 600, true);
    expect(fStr(exact25And40.decisions.editorFalseAlarmDelta)).toBe("1/4");
    expect(exact25And40.decisions.learnedBlindSuspicion).toBe(true);
    expect(fStr(exact25And40.decisions.timingRatio)).toBe("7/5");
    expect(exact25And40.decisions.timeOnTaskConfound).toBe(false);

    // 841 vs 600 (strictly > 40%) -> TRUE
    const over40 = mk(0, 0, 841, 600, true);
    expect(over40.decisions.timeOnTaskConfound).toBe(true);
    expect(over40.decisions.learnedBlindSuspicion).toBe(false);

    // Exact +25 pp with editor reversal gain == 0 -> FALSE
    const zeroRevGain = mk(0, 1, 600, 600, false);
    expect(zeroRevGain.decisions.learnedBlindSuspicion).toBe(false);
  });

  it("handles empty denominators safely (zero core completers in one arm, zero delayed completers)", () => {
    const ds = buildSynthDataset([
      { id: "ED1", condition: "editor", formOrder: "A_B", status: "delayed_missing" },
      { id: "WO1", condition: "worked_example", formOrder: "B_A", status: "incomplete" },
    ]);
    const report = analyzeCsv(ds.exportCsv, ds.enrollmentCsv, { resamples: 200 });
    expect(report.arms.worked_example.enrolled).toBe(1);
    expect(report.arms.worked_example.zeroResponseEnrolled).toBe(1);
    expect(report.arms.worked_example.coreCompleters).toBe(0);
    expect(report.arms.worked_example.meanSubgroupHnGain).toBeNull();
    expect(report.arms.worked_example.delayedReturnRate.rate).toBeNull();
    expect(report.arms.editor.delayedFalseAlarmRate.rate).toBeNull();
    expect(report.decisions.editorMinusControlGain).toBeNull();
    expect(report.decisions.noEditorAdvantage).toBeNull();
    expect(report.decisions.timeOnTaskConfound).toBeNull();
  });

  it("validates return booking window using 28-min core + 48h + 8-min delayed", () => {
    const close = "2026-12-27T23:45:00.000Z";
    // Exact fit: 2026-12-27T23:45 - 48h - 28m - 8m = 2026-12-25T23:09:00.000Z
    const exactOk = checkReturnBooking("2026-12-25T23:09:00.000Z", close);
    expect(exactOk.valid).toBe(true);
    expect(exactOk.slackMs).toBe(0);

    const oneMsLate = checkReturnBooking("2026-12-25T23:09:00.001Z", close);
    expect(oneMsLate.valid).toBe(false);
    expect(oneMsLate.slackMs).toBe(-1);
  });
});

describe("P2 fail-closed integrity validation", () => {
  it("rejects orphan responses, duplicate enrollment IDs, inconsistent counts, tampered scores, and bad statuses", () => {
    // 1. Orphan response
    const orphanExport = `${TOY_EXPORT}GHOST,editor,A_B,0.4.2,1,pre,A,a1-airlines,by_level,A.clear|B.clear,2,0,1,1,1,1,4,1,0,0,,1,60,,,,,,0,\n`;
    expect(() => analyzeCsv(orphanExport, TOY_ENROLLMENT)).toThrow(/orphan response/i);

    // 2. Duplicate session_id in enrollment
    const dupEnr = `${TOY_ENROLLMENT}S01,editor,A_B,0.4.2,1,2026-12-27T23:45:00.000Z,incomplete,,2026-12-27T23:45:00.000Z,core_incomplete,,,0\n`;
    expect(() => analyzeCsv(TOY_EXPORT, dupEnr)).toThrow(/duplicate session_id/i);

    // 3. Inconsistent accepted_count
    const badCountEnr = TOY_ENROLLMENT.replace(",13\nS02", ",12\nS02");
    expect(() => analyzeCsv(TOY_EXPORT, badCountEnr)).toThrow(/accepted_count/i);

    // 4. Tampered score
    const badScoreExp = TOY_EXPORT.replace(
      "S01,editor,A_B,0.4.2,1,pre,A,a1-airlines,by_level,A.storm|B.storm,3,0,1,0,0,1,2,",
      "S01,editor,A_B,0.4.2,1,pre,A,a1-airlines,by_level,A.storm|B.storm,3,0,1,1,0,1,3,",
    );
    expect(() => analyzeCsv(badScoreExp, TOY_ENROLLMENT)).toThrow(/do not match canonical answer key/i);

    // 5. main_timeout with mismatched incomplete_at != main_deadline_at
    const badTimeoutEnr = TOY_ENROLLMENT.replace(
      "S03,editor,A_B,0.4.2,1,2026-12-27T23:45:00.000Z,incomplete,2026-12-20T17:10:00.000Z,2026-12-20T17:10:00.000Z,main_timeout,,,3",
      "S03,editor,A_B,0.4.2,1,2026-12-27T23:45:00.000Z,incomplete,2026-12-20T17:10:00.000Z,2026-12-20T17:11:00.000Z,main_timeout,,,3",
    );
    expect(() => analyzeCsv(TOY_EXPORT, badTimeoutEnr)).toThrow(/must equal main_deadline_at/i);

    // 6. Delayed row with hours_since_post < 48
    const earlyDelayExp = TOY_EXPORT.replace(",50\nS01,editor,A_B,0.4.2,1,delayed,D,d2-assembly", ",47.9\nS01,editor,A_B,0.4.2,1,delayed,D,d2-assembly");
    expect(() => analyzeCsv(earlyDelayExp, TOY_ENROLLMENT)).toThrow(/at least 48/i);
  });
});
