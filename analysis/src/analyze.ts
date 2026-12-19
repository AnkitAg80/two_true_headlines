/**
 * Two True Headlines pilot analysis.
 *
 * CLI:  npm run analyze -- export.csv enrollment.csv [--seed N] [--resamples N] [--json]
 *
 * Starts from enrollment.csv and left-joins accepted responses from export.csv.
 * All decision rules use exact fractions (BigInt via ./rational.js); no floats
 * are used for any threshold or comparison. Percentages are display only.
 *
 * Exported functions: parse/validate, analyze, booking check, report renderer.
 */

import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseCsv } from "./csv.js";
import {
  addFrac,
  cmpFrac,
  divFrac,
  eqFrac,
  frac,
  formatFracDecimal,
  formatFracExact,
  formatFracPct,
  gtFrac,
  gteFrac,
  ltFrac,
  meanFracs,
  mulFrac,
  parseDecimalToFrac,
  subFrac,
  ZERO,
  type Frac,
} from "./rational.js";
import { bootstrapDiffMeansCi, bootstrapMeanCi } from "./bootstrap.js";
import type {
  AnalysisReport,
  AnalyzeOptions,
  ArmSummary,
  BookingCheckResult,
  ComparisonChoice,
  Condition,
  DecisionFlags,
  EnrollmentRow,
  EnrollmentStatus,
  ExportRow,
  FormId,
  FormOrder,
  IncompleteReason,
  ParticipantTrajectory,
  RateMetric,
  StudyPhase,
} from "./types.js";

export const DEFAULT_SEED = 20_261_220;
export const DEFAULT_RESAMPLES = 10_000;

export const EXPORT_HEADERS = [
  "session_id",
  "condition",
  "form_order",
  "content_version",
  "protocol_version",
  "phase",
  "form_id",
  "case_id",
  "comparison",
  "numbers",
  "headline",
  "limitation",
  "score_comparison",
  "score_numbers",
  "score_headline",
  "score_limitation",
  "total",
  "is_reversal",
  "is_overall_correct",
  "is_mediator",
  "false_alarm",
  "opened_breakdown",
  "seconds_on_case",
  "seconds_to_goal",
  "moves_to_goal",
  "moves",
  "rejected_moves",
  "resets",
  "hints",
  "hours_since_post",
] as const;

export const ENROLLMENT_HEADERS = [
  "session_id",
  "condition",
  "form_order",
  "content_version",
  "protocol_version",
  "snapshot_at",
  "status",
  "main_deadline_at",
  "incomplete_at",
  "incomplete_reason",
  "post_done_at",
  "delayed_done_at",
  "accepted_count",
] as const;

export const CORE_RESPONSE_COUNT = 10;
export const DELAYED_RESPONSE_COUNT = 3;
const FORTY_EIGHT_HOURS_MS = 48 * 60 * 60 * 1000;
const MIN_CORE_COMPLETERS = 8;
const TIMING_THRESHOLD = frac(7, 5); // strictly > 40% slower than the other arm
const LEARNED_SUSPICION_DELTA = frac(1, 4); // >= 25 percentage points

const FORM_A_CASES = ["a1-airlines", "a2-couriers", "a3-trains"] as const;
const FORM_B_CASES = ["b1-treatments", "b2-courses", "b3-studios"] as const;
const FORM_D_CASES = ["d1-colleges", "d2-assembly", "d3-studyapp"] as const;
const PRACTICE_CASES = [
  "main-coaching",
  "t1-hospitals",
  "t2-freethrows",
  "t3-tutoring",
] as const;

interface CaseMeta {
  readonly key: {
    readonly comparison: ComparisonChoice;
    readonly numbers: readonly [string, string];
    readonly headline: 0 | 1 | 2 | 3;
    readonly limitation: 0 | 1 | 2 | 3;
  };
  readonly isReversal: 0 | 1;
  readonly isOverallCorrect: 0 | 1;
  readonly isMediator: 0 | 1;
  readonly falseAlarmEligible: boolean;
}

export const PILOT_CASES: Readonly<Record<string, CaseMeta>> = {
  // Practice path (levels.md section 6)
  "main-coaching": {
    key: { comparison: "by_level", numbers: ["A.fnd", "B.fnd"], headline: 2, limitation: 0 },
    isReversal: 1,
    isOverallCorrect: 0,
    isMediator: 0,
    falseAlarmEligible: false,
  },
  "t1-hospitals": {
    key: { comparison: "by_level", numbers: ["A.mild", "B.mild"], headline: 2, limitation: 0 },
    isReversal: 1,
    isOverallCorrect: 0,
    isMediator: 0,
    falseAlarmEligible: false,
  },
  "t2-freethrows": {
    key: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 0, limitation: 3 },
    isReversal: 0,
    isOverallCorrect: 1,
    isMediator: 0,
    falseAlarmEligible: false,
  },
  "t3-tutoring": {
    key: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 0, limitation: 2 },
    isReversal: 0,
    isOverallCorrect: 0,
    isMediator: 1,
    falseAlarmEligible: false,
  },
  // Form A
  "a1-airlines": {
    key: { comparison: "by_level", numbers: ["A.clear", "B.clear"], headline: 2, limitation: 0 },
    isReversal: 1,
    isOverallCorrect: 0,
    isMediator: 0,
    falseAlarmEligible: false,
  },
  "a2-couriers": {
    key: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 0, limitation: 3 },
    isReversal: 0,
    isOverallCorrect: 1,
    isMediator: 0,
    falseAlarmEligible: true,
  },
  "a3-trains": {
    key: { comparison: "by_level", numbers: ["A.local", "B.local"], headline: 3, limitation: 0 },
    isReversal: 0,
    isOverallCorrect: 0,
    isMediator: 0,
    falseAlarmEligible: false,
  },
  // Form B
  "b1-treatments": {
    key: { comparison: "by_level", numbers: ["A.low", "B.low"], headline: 3, limitation: 0 },
    isReversal: 1,
    isOverallCorrect: 0,
    isMediator: 0,
    falseAlarmEligible: false,
  },
  "b2-courses": {
    key: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 1, limitation: 3 },
    isReversal: 0,
    isOverallCorrect: 1,
    isMediator: 0,
    falseAlarmEligible: true,
  },
  "b3-studios": {
    key: { comparison: "by_level", numbers: ["A.evening", "B.evening"], headline: 2, limitation: 0 },
    isReversal: 0,
    isOverallCorrect: 0,
    isMediator: 0,
    falseAlarmEligible: false,
  },
  // Form D
  "d1-colleges": {
    key: { comparison: "by_level", numbers: ["A.hum", "B.hum"], headline: 3, limitation: 0 },
    isReversal: 1,
    isOverallCorrect: 0,
    isMediator: 0,
    falseAlarmEligible: false,
  },
  "d2-assembly": {
    key: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 0, limitation: 3 },
    isReversal: 0,
    isOverallCorrect: 1,
    isMediator: 0,
    falseAlarmEligible: true,
  },
  "d3-studyapp": {
    key: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 0, limitation: 2 },
    isReversal: 0,
    isOverallCorrect: 0,
    isMediator: 1,
    falseAlarmEligible: false,
  },
};

const CONDITIONS: readonly Condition[] = ["editor", "worked_example"];
const FORM_ORDERS: readonly FormOrder[] = ["A_B", "B_A"];
const PHASES: readonly StudyPhase[] = ["pre", "practice", "post", "delayed"];
const STATUSES: readonly EnrollmentStatus[] = [
  "active",
  "waiting",
  "incomplete",
  "delayed_missing",
  "complete",
];
const INCOMPLETE_REASONS: readonly IncompleteReason[] = ["", "main_timeout", "core_incomplete"];

const REVERSAL_BY_FORM: Readonly<Record<"A" | "B", string>> = {
  A: "a1-airlines",
  B: "b1-treatments",
};
const OVERALL_BY_FORM: Readonly<Record<"A" | "B", string>> = {
  A: "a2-couriers",
  B: "b2-courses",
};
const SUBGROUP_BY_FORM: Readonly<Record<"A" | "B", string>> = {
  A: "a3-trains",
  B: "b3-studios",
};

function fail(message: string): never {
  throw new Error(message);
}

function rowToRecord(headers: readonly string[], row: readonly string[]): Record<string, string> {
  const record: Record<string, string> = {};
  for (let i = 0; i < headers.length; i += 1) {
    record[headers[i]!] = row[i] ?? "";
  }
  return record;
}

function expectHeaders(actual: readonly string[], expected: readonly string[], label: string): void {
  if (actual.length !== expected.length) {
    fail(`${label}: expected ${expected.length} columns, got ${actual.length}`);
  }
  for (let i = 0; i < expected.length; i += 1) {
    if (actual[i] !== expected[i]) {
      fail(`${label}: column ${i + 1} must be "${expected[i]}", got "${actual[i] ?? ""}"`);
    }
  }
}

function parseUtcMs(raw: string, field: string): number {
  const trimmed = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(trimmed)) {
    fail(`${field}: expected UTC ISO instant, got "${raw}"`);
  }
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) fail(`${field}: invalid UTC instant "${raw}"`);
  return ms;
}

function parseNonNegativeInt(raw: string, field: string): number {
  if (!/^\d+$/.test(raw)) fail(`${field}: expected non-negative integer, got "${raw}"`);
  const n = Number(raw);
  if (!Number.isSafeInteger(n)) fail(`${field}: integer out of safe range "${raw}"`);
  return n;
}

function parseFlag(raw: string, field: string): 0 | 1 {
  if (raw === "0") return 0;
  if (raw === "1") return 1;
  fail(`${field}: expected 0 or 1, got "${raw}"`);
}

function parseCondition(raw: string, field: string): Condition {
  if ((CONDITIONS as readonly string[]).includes(raw)) return raw as Condition;
  fail(`${field}: unknown condition "${raw}"`);
}

function parseFormOrder(raw: string, field: string): FormOrder {
  if ((FORM_ORDERS as readonly string[]).includes(raw)) return raw as FormOrder;
  fail(`${field}: unknown form_order "${raw}"`);
}

function parsePhase(raw: string, field: string): StudyPhase {
  if ((PHASES as readonly string[]).includes(raw)) return raw as StudyPhase;
  fail(`${field}: unknown phase "${raw}"`);
}

function parseStatus(raw: string, field: string): EnrollmentStatus {
  if ((STATUSES as readonly string[]).includes(raw)) return raw as EnrollmentStatus;
  fail(`${field}: unknown status "${raw}"`);
}

function parseIncompleteReason(raw: string, field: string): IncompleteReason {
  if ((INCOMPLETE_REASONS as readonly string[]).includes(raw)) return raw as IncompleteReason;
  fail(`${field}: unknown incomplete_reason "${raw}"`);
}

function parseComparison(raw: string, field: string): ComparisonChoice {
  if (raw === "overall" || raw === "by_level") return raw;
  fail(`${field}: expected overall or by_level, got "${raw}"`);
}

function parseIndex(raw: string, field: string, max: number): 0 | 1 | 2 | 3 {
  if (!/^\d+$/.test(raw)) fail(`${field}: expected index 0-${max}, got "${raw}"`);
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > max) fail(`${field}: index out of range "${raw}"`);
  return n as 0 | 1 | 2 | 3;
}

function parseOptionalFrac(raw: string, field: string): Frac | null {
  if (raw === "") return null;
  let value: Frac;
  try {
    value = parseDecimalToFrac(raw);
  } catch {
    fail(`${field}: invalid numeric value "${raw}"`);
  }
  if (ltFrac(value, ZERO)) fail(`${field}: negative value "${raw}"`);
  return value;
}

function parseOptionalCount(raw: string, field: string): number | null {
  if (raw === "") return null;
  return parseNonNegativeInt(raw, field);
}

function parseNumbersSet(raw: string, field: string): readonly [string, string] {
  const parts = raw.split("|");
  if (parts.length !== 2) fail(`${field}: expected two references separated by "|", got "${raw}"`);
  const a = parts[0]!;
  const b = parts[1]!;
  const refPattern = /^[AB]\.(?:overall|[A-Za-z][A-Za-z0-9_-]*)$/;
  if (!refPattern.test(a) || !refPattern.test(b)) {
    fail(`${field}: malformed reference pair "${raw}"`);
  }
  if (a === b) fail(`${field}: references must be distinct "${raw}"`);
  return [a, b];
}

function sameRefSet(a: readonly [string, string], b: readonly [string, string]): boolean {
  return (a[0] === b[0] && a[1] === b[1]) || (a[0] === b[1] && a[1] === b[0]);
}

function rateMetric(numerator: number, denominator: number): RateMetric {
  return {
    numerator,
    denominator,
    rate: denominator === 0 ? null : frac(numerator, denominator),
  };
}

function formCases(formId: FormId): readonly string[] {
  if (formId === "A") return FORM_A_CASES;
  if (formId === "B") return FORM_B_CASES;
  if (formId === "D") return FORM_D_CASES;
  return PRACTICE_CASES;
}

function preFormFor(order: FormOrder): "A" | "B" {
  return order === "A_B" ? "A" : "B";
}

function postFormFor(order: FormOrder): "A" | "B" {
  return order === "A_B" ? "B" : "A";
}

interface ParsedEnrollment extends EnrollmentRow {
  readonly rowNumber: number;
  readonly snapshotMs: number;
  readonly mainDeadlineMs: number | null;
  readonly incompleteMs: number | null;
  readonly postDoneMs: number | null;
  readonly delayedDoneMs: number | null;
}

export interface ParsedDataset {
  readonly snapshotAt: string;
  readonly snapshotMs: number;
  readonly contentVersion: string;
  readonly protocolVersion: string;
  readonly enrollment: readonly ParsedEnrollment[];
  readonly responses: readonly ExportRow[];
}

export function parseEnrollmentCsv(csvText: string): readonly ParsedEnrollment[] {
  const { headers, rows } = parseCsv(csvText);
  expectHeaders(headers, ENROLLMENT_HEADERS, "enrollment.csv");
  if (rows.length === 0) fail("enrollment.csv: at least one enrollment row is required");

  const seen = new Set<string>();
  let snapshotAt: string | null = null;
  let snapshotMs: number | null = null;
  let contentVersion: string | null = null;
  let protocolVersion: string | null = null;
  const parsed: ParsedEnrollment[] = [];

  for (let i = 0; i < rows.length; i += 1) {
    const rowNumber = i + 2;
    const rec = rowToRecord(headers, rows[i]!);
    const where = `enrollment.csv row ${rowNumber}`;
    const sessionId = rec.session_id ?? "";
    if (sessionId === "") fail(`${where}: session_id is required`);
    if (seen.has(sessionId)) fail(`${where}: duplicate session_id "${sessionId}"`);
    seen.add(sessionId);

    const condition = parseCondition(rec.condition ?? "", `${where} condition`);
    const formOrder = parseFormOrder(rec.form_order ?? "", `${where} form_order`);
    const cv = rec.content_version ?? "";
    const pv = rec.protocol_version ?? "";
    if (cv === "" || pv === "") fail(`${where}: content_version and protocol_version are required`);
    if (contentVersion === null) contentVersion = cv;
    else if (contentVersion !== cv) fail(`${where}: inconsistent content_version "${cv}"`);
    if (protocolVersion === null) protocolVersion = pv;
    else if (protocolVersion !== pv) fail(`${where}: inconsistent protocol_version "${pv}"`);

    const snap = rec.snapshot_at ?? "";
    const snapMs = parseUtcMs(snap, `${where} snapshot_at`);
    if (snapshotAt === null) {
      snapshotAt = snap;
      snapshotMs = snapMs;
    } else if (snap !== snapshotAt) {
      fail(`${where}: snapshot_at must be identical on every row`);
    }

    const status = parseStatus(rec.status ?? "", `${where} status`);

    const mainDeadlineRaw = rec.main_deadline_at ?? "";
    const incompleteAtRaw = rec.incomplete_at ?? "";
    const postDoneRaw = rec.post_done_at ?? "";
    const delayedDoneRaw = rec.delayed_done_at ?? "";
    const mainDeadlineMs = mainDeadlineRaw === "" ? null : parseUtcMs(mainDeadlineRaw, `${where} main_deadline_at`);
    const incompleteMs = incompleteAtRaw === "" ? null : parseUtcMs(incompleteAtRaw, `${where} incomplete_at`);
    const postDoneMs = postDoneRaw === "" ? null : parseUtcMs(postDoneRaw, `${where} post_done_at`);
    const delayedDoneMs = delayedDoneRaw === "" ? null : parseUtcMs(delayedDoneRaw, `${where} delayed_done_at`);

    const reason = parseIncompleteReason(rec.incomplete_reason ?? "", `${where} incomplete_reason`);
    const acceptedCount = parseNonNegativeInt(rec.accepted_count ?? "", `${where} accepted_count`);

    if (status === "incomplete") {
      if (incompleteMs === null) fail(`${where}: incomplete session requires incomplete_at`);
      if (reason === "") fail(`${where}: incomplete session requires incomplete_reason`);
      if (postDoneMs !== null || delayedDoneMs !== null) {
        fail(`${where}: incomplete session cannot have post_done_at or delayed_done_at`);
      }
      if (reason === "main_timeout") {
        if (mainDeadlineMs === null) {
          fail(`${where}: main_timeout session requires main_deadline_at`);
        }
        if (incompleteMs !== mainDeadlineMs) {
          fail(`${where}: main_timeout incomplete_at must equal main_deadline_at`);
        }
      }
      if (incompleteMs > snapMs) fail(`${where}: incomplete_at cannot be after snapshot_at`);
    } else {
      if (incompleteMs !== null || reason !== "") {
        fail(`${where}: non-incomplete session cannot have incomplete_at or incomplete_reason`);
      }
      if (status === "waiting" || status === "delayed_missing" || status === "complete") {
        if (postDoneMs === null) fail(`${where}: status ${status} requires post_done_at`);
      }
      if (postDoneMs !== null && postDoneMs > snapMs) {
        fail(`${where}: post_done_at cannot be after snapshot_at`);
      }
      if (status === "complete") {
        if (delayedDoneMs === null) fail(`${where}: complete session requires delayed_done_at`);
        if (postDoneMs === null || delayedDoneMs < postDoneMs + FORTY_EIGHT_HOURS_MS) {
          fail(`${where}: delayed_done_at must be at least 48 hours after post_done_at`);
        }
        if (delayedDoneMs > snapMs) fail(`${where}: delayed_done_at cannot be after snapshot_at`);
      } else if (delayedDoneMs !== null) {
        fail(`${where}: only complete sessions may have delayed_done_at`);
      }
      if (status === "waiting" && postDoneMs !== null && snapMs >= postDoneMs + FORTY_EIGHT_HOURS_MS) {
        fail(`${where}: waiting requires snapshot_at before post_done_at + 48 hours`);
      }
      if (status === "active" && postDoneMs !== null && snapMs < postDoneMs + FORTY_EIGHT_HOURS_MS) {
        fail(`${where}: active session after post_done_at requires snapshot_at at or after post_done_at + 48 hours`);
      }
      if (
        (status === "delayed_missing" || status === "complete") &&
        postDoneMs !== null &&
        snapMs < postDoneMs + FORTY_EIGHT_HOURS_MS
      ) {
        fail(`${where}: status ${status} is only available at or after post_done_at + 48 hours`);
      }
    }

    parsed.push({
      rowNumber,
      session_id: sessionId,
      condition,
      form_order: formOrder,
      content_version: cv,
      protocol_version: pv,
      snapshot_at: snap,
      status,
      main_deadline_at: mainDeadlineRaw === "" ? null : mainDeadlineRaw,
      incomplete_at: incompleteAtRaw === "" ? null : incompleteAtRaw,
      incomplete_reason: reason,
      post_done_at: postDoneRaw === "" ? null : postDoneRaw,
      delayed_done_at: delayedDoneRaw === "" ? null : delayedDoneRaw,
      accepted_count: acceptedCount,
      snapshotMs: snapMs,
      mainDeadlineMs,
      incompleteMs,
      postDoneMs,
      delayedDoneMs,
    });
  }

  return parsed;
}

export function parseExportCsv(
  csvText: string,
  enrollment: readonly ParsedEnrollment[],
): readonly ExportRow[] {
  const { headers, rows } = parseCsv(csvText);
  expectHeaders(headers, EXPORT_HEADERS, "export.csv");
  const bySession = new Map(enrollment.map((e) => [e.session_id, e]));
  const seenKeys = new Set<string>();
  const parsed: ExportRow[] = [];

  for (let i = 0; i < rows.length; i += 1) {
    const rowNumber = i + 2;
    const rec = rowToRecord(headers, rows[i]!);
    const where = `export.csv row ${rowNumber}`;
    const sessionId = rec.session_id ?? "";
    const enrollmentRow = bySession.get(sessionId);
    if (enrollmentRow === undefined) {
      fail(`${where}: orphan response for unknown session_id "${sessionId}"`);
    }
    const condition = parseCondition(rec.condition ?? "", `${where} condition`);
    const formOrder = parseFormOrder(rec.form_order ?? "", `${where} form_order`);
    const contentVersion = rec.content_version ?? "";
    const protocolVersion = rec.protocol_version ?? "";
    if (condition !== enrollmentRow.condition) fail(`${where}: condition conflicts with enrollment`);
    if (formOrder !== enrollmentRow.form_order) fail(`${where}: form_order conflicts with enrollment`);
    if (contentVersion !== enrollmentRow.content_version) fail(`${where}: content_version conflicts with enrollment`);
    if (protocolVersion !== enrollmentRow.protocol_version) {
      fail(`${where}: protocol_version conflicts with enrollment`);
    }

    const phase = parsePhase(rec.phase ?? "", `${where} phase`);
    const formIdRaw = rec.form_id ?? "";
    if (!["", "A", "B", "D"].includes(formIdRaw)) fail(`${where}: invalid form_id "${formIdRaw}"`);
    const formId = formIdRaw as FormId;
    const caseId = rec.case_id ?? "";
    const meta = PILOT_CASES[caseId];
    if (meta === undefined) fail(`${where}: unknown case_id "${caseId}"`);

    let expectedForm: FormId;
    if (phase === "pre") expectedForm = preFormFor(formOrder);
    else if (phase === "post") expectedForm = postFormFor(formOrder);
    else if (phase === "delayed") expectedForm = "D";
    else expectedForm = "";
    if (formId !== expectedForm) {
      fail(`${where}: form_id "${formId}" does not match phase ${phase} (expected "${expectedForm}")`);
    }
    if (!formCases(formId).includes(caseId)) {
      fail(`${where}: case "${caseId}" does not belong to form "${formId}"/phase ${phase}`);
    }
    const phaseKey = `${sessionId}|${phase}|${caseId}`;
    if (seenKeys.has(phaseKey)) fail(`${where}: duplicate response for (${sessionId}, ${phase}, ${caseId})`);
    seenKeys.add(phaseKey);

    const comparison = parseComparison(rec.comparison ?? "", `${where} comparison`);
    const numbers = parseNumbersSet(rec.numbers ?? "", `${where} numbers`);
    const headline = parseIndex(rec.headline ?? "", `${where} headline`, 3);
    const limitation = parseIndex(rec.limitation ?? "", `${where} limitation`, 3);

    const scoreComparison = parseFlag(rec.score_comparison ?? "", `${where} score_comparison`);
    const scoreNumbers = parseFlag(rec.score_numbers ?? "", `${where} score_numbers`);
    const scoreHeadline = parseFlag(rec.score_headline ?? "", `${where} score_headline`);
    const scoreLimitation = parseFlag(rec.score_limitation ?? "", `${where} score_limitation`);
    const total = parseNonNegativeInt(rec.total ?? "", `${where} total`);

    const expectedScoreComparison: 0 | 1 = comparison === meta.key.comparison ? 1 : 0;
    const expectedScoreNumbers: 0 | 1 = sameRefSet(numbers, meta.key.numbers) ? 1 : 0;
    const expectedScoreHeadline: 0 | 1 = headline === meta.key.headline ? 1 : 0;
    const expectedScoreLimitation: 0 | 1 = limitation === meta.key.limitation ? 1 : 0;
    const expectedTotal =
      expectedScoreComparison + expectedScoreNumbers + expectedScoreHeadline + expectedScoreLimitation;
    if (
      scoreComparison !== expectedScoreComparison ||
      scoreNumbers !== expectedScoreNumbers ||
      scoreHeadline !== expectedScoreHeadline ||
      scoreLimitation !== expectedScoreLimitation ||
      total !== expectedTotal
    ) {
      fail(`${where}: exported item scores/total do not match canonical answer key for ${caseId}`);
    }

    const isReversal = parseFlag(rec.is_reversal ?? "", `${where} is_reversal`);
    const isOverallCorrect = parseFlag(rec.is_overall_correct ?? "", `${where} is_overall_correct`);
    const isMediator = parseFlag(rec.is_mediator ?? "", `${where} is_mediator`);
    if (
      isReversal !== meta.isReversal ||
      isOverallCorrect !== meta.isOverallCorrect ||
      isMediator !== meta.isMediator
    ) {
      fail(`${where}: exported case flags do not match case type for ${caseId}`);
    }

    let falseAlarm: 0 | 1 | null;
    if (meta.falseAlarmEligible) {
      falseAlarm = parseFlag(rec.false_alarm ?? "", `${where} false_alarm`);
      const expectedFalseAlarm: 0 | 1 =
        comparison === "by_level" || headline !== meta.key.headline ? 1 : 0;
      if (falseAlarm !== expectedFalseAlarm) {
        fail(`${where}: false_alarm does not match comparison/headline for ${caseId}`);
      }
    } else {
      if ((rec.false_alarm ?? "") !== "") {
        fail(`${where}: false_alarm must be empty on non-eligible case ${caseId}`);
      }
      falseAlarm = null;
    }

    let openedBreakdown: 0 | 1 | null;
    if (phase === "practice") {
      const raw = rec.opened_breakdown ?? "";
      openedBreakdown = raw === "" ? null : parseFlag(raw, `${where} opened_breakdown`);
    } else {
      openedBreakdown = parseFlag(rec.opened_breakdown ?? "", `${where} opened_breakdown`);
    }

    const secondsOnCase = parseOptionalFrac(rec.seconds_on_case ?? "", `${where} seconds_on_case`);
    if (secondsOnCase === null) fail(`${where}: accepted response requires seconds_on_case`);
    const secondsToGoal = parseOptionalFrac(rec.seconds_to_goal ?? "", `${where} seconds_to_goal`);
    const movesToGoal = parseOptionalCount(rec.moves_to_goal ?? "", `${where} moves_to_goal`);
    const moves = parseOptionalCount(rec.moves ?? "", `${where} moves`);
    const rejectedMoves = parseOptionalCount(rec.rejected_moves ?? "", `${where} rejected_moves`);
    const resets = parseOptionalCount(rec.resets ?? "", `${where} resets`);
    const hints = parseOptionalCount(rec.hints ?? "", `${where} hints`);
    const hoursSincePost = parseOptionalFrac(rec.hours_since_post ?? "", `${where} hours_since_post`);

    if (phase === "delayed") {
      if (hoursSincePost === null) fail(`${where}: delayed row requires hours_since_post`);
      if (ltFrac(hoursSincePost, frac(48, 1))) {
        fail(`${where}: hours_since_post must be at least 48 on delayed rows`);
      }
    } else if (hoursSincePost !== null) {
      fail(`${where}: hours_since_post must be empty outside delayed phase`);
    }

    parsed.push({
      session_id: sessionId,
      condition,
      form_order: formOrder,
      content_version: contentVersion,
      protocol_version: protocolVersion,
      phase,
      form_id: formId,
      case_id: caseId,
      comparison,
      numbers: rec.numbers ?? "",
      headline,
      limitation,
      score_comparison: scoreComparison,
      score_numbers: scoreNumbers,
      score_headline: scoreHeadline,
      score_limitation: scoreLimitation,
      total,
      is_reversal: isReversal,
      is_overall_correct: isOverallCorrect,
      is_mediator: isMediator,
      false_alarm: falseAlarm,
      opened_breakdown: openedBreakdown,
      seconds_on_case: secondsOnCase,
      seconds_to_goal: secondsToGoal,
      moves_to_goal: movesToGoal,
      moves,
      rejected_moves: rejectedMoves,
      resets,
      hints,
      hours_since_post: hoursSincePost,
    });
  }

  return parsed;
}

export function loadDataset(exportCsvText: string, enrollmentCsvText: string): ParsedDataset {
  const enrollment = parseEnrollmentCsv(enrollmentCsvText);
  const responses = parseExportCsv(exportCsvText, enrollment);

  const bySession = new Map<string, ExportRow[]>();
  for (const r of responses) {
    const list = bySession.get(r.session_id);
    if (list === undefined) bySession.set(r.session_id, [r]);
    else list.push(r);
  }

  for (const e of enrollment) {
    const rows = bySession.get(e.session_id) ?? [];
    const where = `session ${e.session_id}`;
    if (e.accepted_count !== rows.length) {
      fail(`${where}: accepted_count ${e.accepted_count} != ${rows.length} response rows`);
    }
    const countPhase = (phase: StudyPhase): number => rows.filter((r) => r.phase === phase).length;
    const preCount = countPhase("pre");
    const practiceCount = countPhase("practice");
    const postCount = countPhase("post");
    const delayedCount = countPhase("delayed");

    if (preCount > 3 || practiceCount > 4 || postCount > 3 || delayedCount > 3) {
      fail(`${where}: too many responses in a phase`);
    }

    if (e.post_done_at !== null) {
      if (preCount !== 3 || practiceCount !== 4 || postCount !== 3) {
        fail(`${where}: post_done_at requires complete core (3 pre, 4 practice, 3 post)`);
      }
    }
    if (e.status === "complete") {
      if (delayedCount !== 3) fail(`${where}: complete status requires all 3 delayed responses`);
      if (e.accepted_count !== CORE_RESPONSE_COUNT + DELAYED_RESPONSE_COUNT) {
        fail(`${where}: complete session must have 13 accepted responses`);
      }
    } else if (delayedCount === 3) {
      fail(`${where}: 3 delayed responses require complete status`);
    }
    if (e.status === "waiting") {
      if (delayedCount !== 0) fail(`${where}: waiting session cannot have delayed responses`);
      if (e.accepted_count !== CORE_RESPONSE_COUNT) {
        fail(`${where}: waiting session must have 10 accepted responses`);
      }
    }
    if (e.status === "delayed_missing") {
      if (delayedCount >= DELAYED_RESPONSE_COUNT) {
        fail(`${where}: delayed_missing requires an incomplete delayed form`);
      }
    }
    if (e.status === "incomplete") {
      if (e.post_done_at !== null || postCount > 0 || delayedCount > 0) {
        fail(`${where}: incomplete session cannot contain post or delayed responses`);
      }
      if (e.incomplete_reason === "main_timeout" && rows.some((r) => r.case_id === "main-coaching")) {
        fail(`${where}: main_timeout session cannot have an accepted main-coaching response`);
      }
    }

    const delayedRows = rows.filter((r) => r.phase === "delayed");
    if (delayedRows.length > 0) {
      const hours = delayedRows[0]!.hours_since_post;
      if (hours === null) fail(`${where}: delayed row missing hours_since_post`);
      for (const r of delayedRows) {
        if (r.hours_since_post === null || !eqFrac(r.hours_since_post, hours)) {
          fail(`${where}: hours_since_post must be identical on all delayed rows`);
        }
      }
    }
  }

  return {
    snapshotAt: enrollment[0]!.snapshot_at,
    snapshotMs: enrollment[0]!.snapshotMs,
    contentVersion: enrollment[0]!.content_version,
    protocolVersion: enrollment[0]!.protocol_version,
    enrollment,
    responses,
  };
}

function ratioFromFlags(values: readonly (0 | 1 | null | undefined)[]): RateMetric {
  let numerator = 0;
  let denominator = 0;
  for (const v of values) {
    if (v === null || v === undefined) continue;
    denominator += 1;
    if (v === 1) numerator += 1;
  }
  return rateMetric(numerator, denominator);
}

function meanOfNumbers(values: readonly (number | null)[]): Frac | null {
  return meanFracs(values.filter((v): v is number => v !== null).map((v) => frac(v, 1)));
}

function meanMainAndBootstrap(
  values: readonly number[],
): { mean: Frac | null; values: readonly Frac[] } {
  const exact = values.map((v) => frac(v, 1));
  return { mean: meanFracs(exact), values: exact };
}

function buildTrajectories(
  dataset: ParsedDataset,
  displayOffset = 0,
): readonly ParticipantTrajectory[] {
  const bySession = new Map<string, Map<string, ExportRow>>();
  for (const r of dataset.responses) {
    let map = bySession.get(r.session_id);
    if (map === undefined) {
      map = new Map<string, ExportRow>();
      bySession.set(r.session_id, map);
    }
    map.set(`${r.phase}|${r.case_id}`, r);
  }

  return dataset.enrollment.map((e, index) => {
    const rows = bySession.get(e.session_id) ?? new Map<string, ExportRow>();
    const preForm = preFormFor(e.form_order);
    const postForm = postFormFor(e.form_order);
    const get = (phase: StudyPhase, caseId: string): ExportRow | undefined =>
      rows.get(`${phase}|${caseId}`);
    const phaseRows = (phase: StudyPhase): ExportRow[] => {
      const out: ExportRow[] = [];
      for (const r of rows.values()) if (r.phase === phase) out.push(r);
      return out;
    };
    const openedRate = (phase: StudyPhase): RateMetric => {
      const list = phaseRows(phase);
      const numerator = list.filter((r) => r.opened_breakdown === 1).length;
      return rateMetric(numerator, list.length);
    };

    const preRev = get("pre", REVERSAL_BY_FORM[preForm]);
    const postRev = get("post", REVERSAL_BY_FORM[postForm]);
    const preOverall = get("pre", OVERALL_BY_FORM[preForm]);
    const postOverall = get("post", OVERALL_BY_FORM[postForm]);
    const preSubgroup = get("pre", SUBGROUP_BY_FORM[preForm]);
    const postSubgroup = get("post", SUBGROUP_BY_FORM[postForm]);
    const practiceMediator = get("practice", "t3-tutoring");
    const delayedReversal = get("delayed", "d1-colleges");
    const delayedOverall = get("delayed", "d2-assembly");
    const delayedMediator = get("delayed", "d3-studyapp");
    const main = get("practice", "main-coaching");

    const preReversalScore = preRev?.total ?? null;
    const postReversalScore = postRev?.total ?? null;
    const reversalGain =
      preReversalScore !== null && postReversalScore !== null
        ? postReversalScore - preReversalScore
        : null;

    // Primary outcome (docs/evaluation.md 19 Dec override):
    // subgroup-scope headline + numbers accuracy (a1+a3 or b1+b3, 0-4 per form)
    const preSubgroupHeadlineScore =
      preRev !== undefined && preSubgroup !== undefined
        ? preRev.score_headline + preSubgroup.score_headline
        : null;
    const postSubgroupHeadlineScore =
      postRev !== undefined && postSubgroup !== undefined
        ? postRev.score_headline + postSubgroup.score_headline
        : null;
    const preSubgroupNumbersScore =
      preRev !== undefined && preSubgroup !== undefined
        ? preRev.score_numbers + preSubgroup.score_numbers
        : null;
    const postSubgroupNumbersScore =
      postRev !== undefined && postSubgroup !== undefined
        ? postRev.score_numbers + postSubgroup.score_numbers
        : null;
    const preSubgroupHnScore =
      preSubgroupHeadlineScore !== null && preSubgroupNumbersScore !== null
        ? preSubgroupHeadlineScore + preSubgroupNumbersScore
        : null;
    const postSubgroupHnScore =
      postSubgroupHeadlineScore !== null && postSubgroupNumbersScore !== null
        ? postSubgroupHeadlineScore + postSubgroupNumbersScore
        : null;
    const subgroupHnGain =
      preSubgroupHnScore !== null && postSubgroupHnScore !== null
        ? postSubgroupHnScore - preSubgroupHnScore
        : null;
    const delayedSubgroupHnScore =
      delayedReversal !== undefined
        ? delayedReversal.score_headline + delayedReversal.score_numbers
        : null;

    // Secondary scope-reading measure (comparison + limitation across all 3 form items, 0-6 per form)
    const scopeReadingSum = (items: readonly (ExportRow | undefined)[]): number | null => {
      if (items.length !== 3 || items.some((x) => x === undefined)) return null;
      return items.reduce((acc, x) => acc + x!.score_comparison + x!.score_limitation, 0);
    };
    const preScopeReadingScore = scopeReadingSum([preRev, preOverall, preSubgroup]);
    const postScopeReadingScore = scopeReadingSum([postRev, postOverall, postSubgroup]);
    const delayedScopeReadingScore = scopeReadingSum([delayedReversal, delayedOverall, delayedMediator]);

    const delayedRows = phaseRows("delayed");
    const hoursSincePost = delayedRows.length > 0 ? (delayedRows[0]!.hours_since_post ?? null) : null;
    const isCoreCompleter = e.status !== "incomplete" && e.post_done_at !== null;
    const isDelayedCompleter = e.status !== "incomplete" && delayedRows.length === DELAYED_RESPONSE_COUNT;

    return {
      displayLabel: `P${String(displayOffset + index + 1).padStart(2, "0")}`,
      sessionId: e.session_id,
      condition: e.condition,
      formOrder: e.form_order,
      status: e.status,
      incompleteReason: e.incomplete_reason,
      acceptedCount: e.accepted_count,
      isCoreCompleter,
      isDelayedCompleter,
      preSubgroupHnScore,
      postSubgroupHnScore,
      subgroupHnGain,
      preSubgroupHeadlineScore,
      postSubgroupHeadlineScore,
      preSubgroupNumbersScore,
      postSubgroupNumbersScore,
      delayedSubgroupHnScore,
      preScopeReadingScore,
      postScopeReadingScore,
      delayedScopeReadingScore,
      preReversalScore,
      postReversalScore,
      reversalGain,
      preOverallScore: preOverall?.total ?? null,
      postOverallScore: postOverall?.total ?? null,
      preSubgroupSameScore: preSubgroup?.total ?? null,
      postSubgroupSameScore: postSubgroup?.total ?? null,
      preFalseAlarm: preOverall?.false_alarm ?? null,
      postFalseAlarm: postOverall?.false_alarm ?? null,
      practiceMediatorScore: practiceMediator?.total ?? null,
      practiceMediatorOverallCorrect:
        practiceMediator === undefined
          ? null
          : practiceMediator.comparison === "overall"
            ? 1
            : 0,
      delayedReversalScore: delayedReversal?.total ?? null,
      delayedOverallScore: delayedOverall?.total ?? null,
      delayedMediatorScore: delayedMediator?.total ?? null,
      delayedMediatorOverallCorrect:
        delayedMediator === undefined
          ? null
          : delayedMediator.comparison === "overall"
            ? 1
            : 0,
      delayedFalseAlarm: delayedOverall?.false_alarm ?? null,
      hoursSincePost,
      openedBreakdownPre: openedRate("pre"),
      openedBreakdownPost: openedRate("post"),
      openedBreakdownDelayed: openedRate("delayed"),
      mainSeconds: main?.seconds_on_case ?? null,
      mainMoves: main?.moves ?? null,
      mainMovesToGoal: main?.moves_to_goal ?? null,
      mainResets: main?.resets ?? null,
    };
  });
}

function poolOpened(
  participants: readonly ParticipantTrajectory[],
  key: "openedBreakdownPre" | "openedBreakdownPost" | "openedBreakdownDelayed",
): RateMetric {
  let numerator = 0;
  let denominator = 0;
  for (const p of participants) {
    numerator += p[key].numerator;
    denominator += p[key].denominator;
  }
  return rateMetric(numerator, denominator);
}

function summarizeArm(
  condition: Condition,
  enrollment: readonly ParsedEnrollment[],
  all: readonly ParticipantTrajectory[],
  seed: number,
  resamples: number,
): {
  summary: ArmSummary;
  primaryGains: readonly Frac[];
  gains: readonly Frac[];
  gainValues: readonly number[];
} {
  const enrolled = enrollment.filter((e) => e.condition === condition);
  const participants = all.filter((p) => p.condition === condition);
  const core = participants.filter((p) => p.isCoreCompleter);
  const delayed = participants.filter((p) => p.isDelayedCompleter);

  const corePrimaryGains: number[] = [];
  const coreGains: number[] = [];
  for (const p of core) {
    if (p.subgroupHnGain === null) {
      fail(`core completer ${p.sessionId} has unpaired subgroup headline+numbers scores`);
    }
    if (p.reversalGain === null) fail(`core completer ${p.sessionId} has unpaired reversal scores`);
    corePrimaryGains.push(p.subgroupHnGain);
    coreGains.push(p.reversalGain);
  }
  const primaryGainFracs = corePrimaryGains.map((g) => frac(g, 1));
  const primaryGainInfo = meanMainAndBootstrap(corePrimaryGains);
  const gainFracs = coreGains.map((g) => frac(g, 1));
  const gainInfo = meanMainAndBootstrap(coreGains);
  const meanPreReversal = meanOfNumbers(core.map((p) => p.preReversalScore));
  const meanPostReversal = meanOfNumbers(core.map((p) => p.postReversalScore));
  const meanPreSubgroupSame = meanOfNumbers(core.map((p) => p.preSubgroupSameScore));
  const meanPostSubgroupSame = meanOfNumbers(core.map((p) => p.postSubgroupSameScore));

  const preFalseAlarmRate = ratioFromFlags(core.map((p) => p.preFalseAlarm));
  const postFalseAlarmRate = ratioFromFlags(core.map((p) => p.postFalseAlarm));
  const delayedFalseAlarmRate = ratioFromFlags(delayed.map((p) => p.delayedFalseAlarm));
  const deltaFrac =
    preFalseAlarmRate.rate !== null && postFalseAlarmRate.rate !== null
      ? subFrac(postFalseAlarmRate.rate, preFalseAlarmRate.rate)
      : null;

  const corePractice = core.filter((p) => p.practiceMediatorScore !== null);
  const practiceMediatorOverallAccuracy = ratioFromFlags(
    corePractice.map((p) => p.practiceMediatorOverallCorrect),
  );

  return {
    summary: {
      condition,
      enrolled: enrolled.length,
      coreCompleters: core.length,
      delayedCompleters: delayed.length,
      activePending: enrolled.filter((e) => e.status === "active").length,
      waitingDelayed: enrolled.filter((e) => e.status === "waiting").length,
      delayedMissing: enrolled.filter((e) => e.status === "delayed_missing").length,
      incompleteTotal: enrolled.filter((e) => e.status === "incomplete").length,
      mainTimeout: enrolled.filter(
        (e) => e.status === "incomplete" && e.incomplete_reason === "main_timeout",
      ).length,
      coreIncomplete: enrolled.filter(
        (e) => e.status === "incomplete" && e.incomplete_reason === "core_incomplete",
      ).length,
      zeroResponseEnrolled: enrolled.filter((e) => e.accepted_count === 0).length,
      delayedReturnRate: rateMetric(delayed.length, core.length),
      meanPreSubgroupHn: meanOfNumbers(core.map((p) => p.preSubgroupHnScore)),
      meanPostSubgroupHn: meanOfNumbers(core.map((p) => p.postSubgroupHnScore)),
      meanSubgroupHnGain: primaryGainInfo.mean ?? meanFracs(primaryGainFracs),
      subgroupHnGainCi95: bootstrapMeanCi(primaryGainFracs, seed + 10, resamples),
      meanPreSubgroupHeadline: meanOfNumbers(core.map((p) => p.preSubgroupHeadlineScore)),
      meanPostSubgroupHeadline: meanOfNumbers(core.map((p) => p.postSubgroupHeadlineScore)),
      meanPreSubgroupNumbers: meanOfNumbers(core.map((p) => p.preSubgroupNumbersScore)),
      meanPostSubgroupNumbers: meanOfNumbers(core.map((p) => p.postSubgroupNumbersScore)),
      delayedSubgroupHnMean: meanOfNumbers(delayed.map((p) => p.delayedSubgroupHnScore)),
      meanPreScopeReading: meanOfNumbers(core.map((p) => p.preScopeReadingScore)),
      meanPostScopeReading: meanOfNumbers(core.map((p) => p.postScopeReadingScore)),
      meanDelayedScopeReading: meanOfNumbers(delayed.map((p) => p.delayedScopeReadingScore)),
      meanPreReversal,
      meanPostReversal,
      meanReversalGain: gainInfo.mean ?? meanFracs(gainFracs),
      reversalGainCi95: bootstrapMeanCi(gainFracs, seed, resamples),
      meanPreSubgroupSame,
      meanPostSubgroupSame,
      preFalseAlarmRate,
      postFalseAlarmRate,
      delayedFalseAlarmRate,
      falseAlarmPreToPostDelta: deltaFrac,
      practiceMediatorMeanScore: meanOfNumbers(core.map((p) => p.practiceMediatorScore)),
      practiceMediatorOverallAccuracy,
      delayedReversalMean: meanOfNumbers(delayed.map((p) => p.delayedReversalScore)),
      delayedMediatorMeanScore: meanOfNumbers(delayed.map((p) => p.delayedMediatorScore)),
      delayedMediatorOverallAccuracy: ratioFromFlags(
        delayed.map((p) => p.delayedMediatorOverallCorrect),
      ),
      openedBreakdownPre: poolOpened(core, "openedBreakdownPre"),
      openedBreakdownPost: poolOpened(core, "openedBreakdownPost"),
      openedBreakdownDelayed: poolOpened(delayed, "openedBreakdownDelayed"),
      meanMainSeconds: meanFracs(
        participants.map((p) => p.mainSeconds).filter((v): v is Frac => v !== null),
      ),
    },
    primaryGains: primaryGainFracs,
    gains: gainFracs,
    gainValues: coreGains,
  };
}

export function analyzeDataset(dataset: ParsedDataset, options: AnalyzeOptions = {}): AnalysisReport {
  const seed = options.seed ?? DEFAULT_SEED;
  const resamples = options.resamples ?? DEFAULT_RESAMPLES;
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) {
    fail(`seed must be an unsigned 32-bit integer, got ${seed}`);
  }
  if (!Number.isSafeInteger(resamples) || resamples <= 0) {
    fail(`resamples must be a positive integer, got ${resamples}`);
  }

  const participants = buildTrajectories(dataset);
  const editor = summarizeArm("editor", dataset.enrollment, participants, seed, resamples);
  const worked = summarizeArm("worked_example", dataset.enrollment, participants, seed + 1, resamples);

  const coreCompletersTotal = editor.summary.coreCompleters + worked.summary.coreCompleters;
  const delayedCompletersTotal =
    editor.summary.delayedCompleters + worked.summary.delayedCompleters;
  const overallDelayedReturnRate = rateMetric(delayedCompletersTotal, coreCompletersTotal);
  const underpoweredCore = coreCompletersTotal < MIN_CORE_COMPLETERS;
  const delayedRetentionUntested =
    underpoweredCore ||
    overallDelayedReturnRate.rate === null ||
    ltFrac(overallDelayedReturnRate.rate, frac(1, 2));

  // Primary outcome comparison: subgroup-scope headline + numbers (docs/evaluation.md 19 Dec override)
  const editorPrimaryGain = editor.summary.meanSubgroupHnGain;
  const workedPrimaryGain = worked.summary.meanSubgroupHnGain;
  const primaryGainDiff =
    editorPrimaryGain !== null && workedPrimaryGain !== null
      ? subFrac(editorPrimaryGain, workedPrimaryGain)
      : null;
  const noEditorAdvantage = primaryGainDiff === null ? null : !gtFrac(primaryGainDiff, ZERO);
  const primaryDiffCi =
    editor.primaryGains.length > 0 && worked.primaryGains.length > 0
      ? bootstrapDiffMeansCi(editor.primaryGains, worked.primaryGains, seed + 12, resamples)
      : null;

  // Secondary reversal total-score comparison
  const editorGain = editor.summary.meanReversalGain;
  const workedGain = worked.summary.meanReversalGain;
  const reversalGainDiff =
    editorGain !== null && workedGain !== null ? subFrac(editorGain, workedGain) : null;
  const noEditorReversalAdvantage =
    reversalGainDiff === null ? null : !gtFrac(reversalGainDiff, ZERO);
  const reversalDiffCi =
    editor.gains.length > 0 && worked.gains.length > 0
      ? bootstrapDiffMeansCi(editor.gains, worked.gains, seed + 2, resamples)
      : null;

  const editorFalseAlarmDelta = editor.summary.falseAlarmPreToPostDelta;
  const learnedBlindSuspicion =
    editorGain === null || editorFalseAlarmDelta === null
      ? null
      : gtFrac(editorGain, ZERO) && gteFrac(editorFalseAlarmDelta, LEARNED_SUSPICION_DELTA);

  const meanEditorSeconds = editor.summary.meanMainSeconds;
  const meanWorkedSeconds = worked.summary.meanMainSeconds;
  let slowerArm: Condition | null = null;
  let timingRatio: Frac | null = null;
  let timeOnTaskConfound: boolean | null = null;
  if (meanEditorSeconds !== null && meanWorkedSeconds !== null) {
    const cmp = cmpFrac(meanEditorSeconds, meanWorkedSeconds);
    if (cmp === 0) {
      slowerArm = null;
      timingRatio = frac(1, 1);
    } else {
      const editorSlower = cmp > 0;
      const slower = editorSlower ? meanEditorSeconds : meanWorkedSeconds;
      const faster = editorSlower ? meanWorkedSeconds : meanEditorSeconds;
      slowerArm = editorSlower ? "editor" : "worked_example";
      timingRatio = faster.n === 0n ? null : divFrac(slower, faster);
    }
    const slower = cmp >= 0 ? meanEditorSeconds : meanWorkedSeconds;
    const faster = cmp >= 0 ? meanWorkedSeconds : meanEditorSeconds;
    timeOnTaskConfound = gtFrac(slower, mulFrac(faster, TIMING_THRESHOLD));
  }

  let reportMode: DecisionFlags["reportMode"];
  if (underpoweredCore) reportMode = "usability_only";
  else if (delayedRetentionUntested) reportMode = "immediate_only";
  else reportMode = "full";

  const decisions: DecisionFlags = {
    primaryOutcome: "subgroup_scope_headline_numbers",
    underpoweredCore,
    coreCompletersTotal,
    delayedCompletersTotal,
    overallDelayedReturnRate,
    delayedRetentionUntested,
    noEditorAdvantage,
    editorMinusControlGain: primaryGainDiff,
    editorMinusControlGainCi95: primaryDiffCi,
    noEditorReversalAdvantage,
    editorMinusControlReversalGain: reversalGainDiff,
    editorMinusControlReversalGainCi95: reversalDiffCi,
    learnedBlindSuspicion,
    editorFalseAlarmDelta,
    timeOnTaskConfound,
    slowerArm,
    timingRatio,
    reportMode,
  };

  return {
    snapshotAt: dataset.snapshotAt,
    contentVersion: dataset.contentVersion,
    protocolVersion: dataset.protocolVersion,
    seed,
    resamples,
    totalEnrolled: dataset.enrollment.length,
    totalResponses: dataset.responses.length,
    arms: { editor: editor.summary, worked_example: worked.summary },
    decisions,
    participants,
  };
}

export function analyzeCsv(
  exportCsvText: string,
  enrollmentCsvText: string,
  options: AnalyzeOptions = {},
): AnalysisReport {
  return analyzeDataset(loadDataset(exportCsvText, enrollmentCsvText), options);
}

const CORE_SESSION_MIN_MS = 28 * 60 * 1000;
const DELAYED_SESSION_MIN_MS = 8 * 60 * 1000;

/**
 * Check that a planned core start at least leaves room for the 28-minute core
 * session (10 responses, evaluation.md v0.4.1), the >= 48 hour delay, and the
 * full 8-minute delayed session before study close. valid is true when slackMs >= 0.
 */
export function checkReturnBooking(
  coreStartUtc: string,
  studyCloseUtc: string,
  coreMinutes = CORE_SESSION_MIN_MS / (60 * 1000),
): BookingCheckResult {
  const coreStart = parseUtcMs(coreStartUtc, "coreStartUtc");
  const studyClose = parseUtcMs(studyCloseUtc, "studyCloseUtc");
  const earliestDelayed = coreStart + coreMinutes * 60 * 1000 + FORTY_EIGHT_HOURS_MS;
  const requiredFinish = earliestDelayed + DELAYED_SESSION_MIN_MS;
  const slackMs = studyClose - requiredFinish;
  return {
    valid: slackMs >= 0,
    coreStartUtc: new Date(coreStart).toISOString(),
    earliestDelayedStartUtc: new Date(earliestDelayed).toISOString(),
    requiredFinishUtc: new Date(requiredFinish).toISOString(),
    studyCloseUtc: new Date(studyClose).toISOString(),
    slackMs,
  };
}

export function serializeReport(report: AnalysisReport): string {
  return JSON.stringify(
    report,
    (_key, value: unknown) => (typeof value === "bigint" ? value.toString() : value),
    2,
  );
}

function fracText(value: Frac | null): string {
  if (value === null) return "n/a";
  return `${formatFracExact(value)} (${formatFracDecimal(value, 4)})`;
}

function rateText(value: RateMetric): string {
  if (value.rate === null) return `n/a (0/${value.denominator} denominator items)`;
  return `${formatFracExact(value.rate)} = ${formatFracPct(value.rate)} (${value.numerator}/${value.denominator})`;
}

function ciText(interval: NonNullable<ArmSummary["reversalGainCi95"]> | null): string {
  if (interval === null) return "n/a";
  return `[${formatFracExact(interval.low)}, ${formatFracExact(interval.high)}] = [${interval.lowNumber.toFixed(4)}, ${interval.highNumber.toFixed(4)}] (seed ${interval.seed}, ${interval.resamples} resamples)`;
}

export function renderReportMarkdown(report: AnalysisReport): string {
  const lines: string[] = [];
  const push = (s = ""): void => {
    lines.push(s);
  };
  const ed = report.arms.editor;
  const wo = report.arms.worked_example;
  const d = report.decisions;

  push("# Two True Headlines — Pilot analysis");
  push();
  push(`- Snapshot: ${report.snapshotAt}`);
  push(`- Content version: ${report.contentVersion} · Protocol version: ${report.protocolVersion}`);
  push(`- Enrolled sessions: ${report.totalEnrolled} · Accepted responses: ${report.totalResponses}`);
  push(`- Bootstrap: ${report.resamples} participant-level resamples per interval · base seed ${report.seed}`);
  push(`- Primary outcome: **${d.primaryOutcome}** (a1+a3 / b1+b3, 0–4 per form)`);
  push(`- Report mode: **${d.reportMode}**`);
  push();
  push("## Decision flags (evaluation.md §4 + 19 Dec override, exact fractions)");
  push();
  push(`- Under-powered core sample (< 8 core completers): **${d.underpoweredCore}** (core completers: ${d.coreCompletersTotal}; delayed completers: ${d.delayedCompletersTotal})`);
  push(`- Overall delayed return rate: ${rateText(d.overallDelayedReturnRate)}`);
  push(`- Delayed retention untested: **${d.delayedRetentionUntested}**`);
  push(`- No editor advantage — PRIMARY subgroup headline+numbers (editor mean gain <= worked-example mean gain): **${String(d.noEditorAdvantage)}** (editor − worked: ${fracText(d.editorMinusControlGain)})`);
  push(`- Editor − worked PRIMARY gain 95% bootstrap CI: ${ciText(d.editorMinusControlGainCi95)}`);
  push(`- No editor advantage — secondary reversal total (editor mean gain <= worked-example mean gain): **${String(d.noEditorReversalAdvantage)}** (editor − worked: ${fracText(d.editorMinusControlReversalGain)})`);
  push(`- Editor − worked secondary reversal gain 95% bootstrap CI: ${ciText(d.editorMinusControlReversalGainCi95)}`);
  push(`- Learned blind suspicion (editor reversal gain > 0 and false-alarm delta >= 25 pp): **${String(d.learnedBlindSuspicion)}** (editor false-alarm delta: ${fracText(d.editorFalseAlarmDelta)})`);
  push(`- Time-on-task confound (one arm strictly > 40% slower on main-coaching): **${String(d.timeOnTaskConfound)}** (slower arm: ${d.slowerArm ?? "none"}; ratio: ${fracText(d.timingRatio)})`);
  push();
  push("## Arm summaries");
  push();
  push("| Measure | editor | worked_example |");
  push("|---|---:|---:|");
  const armRow = (label: string, a: string, b: string): void => push(`| ${label} | ${a} | ${b} |`);
  armRow("Enrolled", String(ed.enrolled), String(wo.enrolled));
  armRow("Core completers", String(ed.coreCompleters), String(wo.coreCompleters));
  armRow("Delayed completers", String(ed.delayedCompleters), String(wo.delayedCompleters));
  armRow("Active (pending)", String(ed.activePending), String(wo.activePending));
  armRow("Waiting for delayed unlock", String(ed.waitingDelayed), String(wo.waitingDelayed));
  armRow("Delayed missing", String(ed.delayedMissing), String(wo.delayedMissing));
  armRow("Incomplete total", String(ed.incompleteTotal), String(wo.incompleteTotal));
  armRow("— main_timeout", String(ed.mainTimeout), String(wo.mainTimeout));
  armRow("— core_incomplete", String(ed.coreIncomplete), String(wo.coreIncomplete));
  armRow("Zero-response enrolled", String(ed.zeroResponseEnrolled), String(wo.zeroResponseEnrolled));
  armRow("Delayed return rate (per core completer)", rateText(ed.delayedReturnRate), rateText(wo.delayedReturnRate));
  armRow("PRIMARY mean pre subgroup headline+numbers (0–4)", fracText(ed.meanPreSubgroupHn), fracText(wo.meanPreSubgroupHn));
  armRow("PRIMARY mean post subgroup headline+numbers (0–4)", fracText(ed.meanPostSubgroupHn), fracText(wo.meanPostSubgroupHn));
  armRow("PRIMARY mean subgroup headline+numbers gain", fracText(ed.meanSubgroupHnGain), fracText(wo.meanSubgroupHnGain));
  armRow("PRIMARY gain 95% CI", ciText(ed.subgroupHnGainCi95), ciText(wo.subgroupHnGainCi95));
  armRow("— subgroup headline pre → post (0–2)", `${fracText(ed.meanPreSubgroupHeadline)} → ${fracText(ed.meanPostSubgroupHeadline)}`, `${fracText(wo.meanPreSubgroupHeadline)} → ${fracText(wo.meanPostSubgroupHeadline)}`);
  armRow("— subgroup numbers pre → post (0–2)", `${fracText(ed.meanPreSubgroupNumbers)} → ${fracText(ed.meanPostSubgroupNumbers)}`, `${fracText(wo.meanPreSubgroupNumbers)} → ${fracText(wo.meanPostSubgroupNumbers)}`);
  armRow("Delayed subgroup headline+numbers (d1, 0–2)", fracText(ed.delayedSubgroupHnMean), fracText(wo.delayedSubgroupHnMean));
  armRow("Secondary scope-reading pre (comp+lim, 0–6)", fracText(ed.meanPreScopeReading), fracText(wo.meanPreScopeReading));
  armRow("Secondary scope-reading post (comp+lim, 0–6)", fracText(ed.meanPostScopeReading), fracText(wo.meanPostScopeReading));
  armRow("Secondary scope-reading delayed (comp+lim, 0–6)", fracText(ed.meanDelayedScopeReading), fracText(wo.meanDelayedScopeReading));
  armRow("Mean pre reversal score (0–4)", fracText(ed.meanPreReversal), fracText(wo.meanPreReversal));
  armRow("Mean post reversal score (0–4)", fracText(ed.meanPostReversal), fracText(wo.meanPostReversal));
  armRow("Mean reversal gain", fracText(ed.meanReversalGain), fracText(wo.meanReversalGain));
  armRow("Reversal gain 95% CI", ciText(ed.reversalGainCi95), ciText(wo.reversalGainCi95));
  armRow("Mean pre same-winner subgroup", fracText(ed.meanPreSubgroupSame), fracText(wo.meanPreSubgroupSame));
  armRow("Mean post same-winner subgroup", fracText(ed.meanPostSubgroupSame), fracText(wo.meanPostSubgroupSame));
  armRow("Pre false-alarm rate (core)", rateText(ed.preFalseAlarmRate), rateText(wo.preFalseAlarmRate));
  armRow("Post false-alarm rate (core)", rateText(ed.postFalseAlarmRate), rateText(wo.postFalseAlarmRate));
  armRow("Delayed false-alarm rate (returners)", rateText(ed.delayedFalseAlarmRate), rateText(wo.delayedFalseAlarmRate));
  armRow("False-alarm pre→post delta", fracText(ed.falseAlarmPreToPostDelta), fracText(wo.falseAlarmPreToPostDelta));
  armRow("Practice mediator mean score", fracText(ed.practiceMediatorMeanScore), fracText(wo.practiceMediatorMeanScore));
  armRow("Practice mediator overall accuracy", rateText(ed.practiceMediatorOverallAccuracy), rateText(wo.practiceMediatorOverallAccuracy));
  armRow("Delayed reversal mean", fracText(ed.delayedReversalMean), fracText(wo.delayedReversalMean));
  armRow("Delayed mediator mean score", fracText(ed.delayedMediatorMeanScore), fracText(wo.delayedMediatorMeanScore));
  armRow("Delayed mediator overall accuracy", rateText(ed.delayedMediatorOverallAccuracy), rateText(wo.delayedMediatorOverallAccuracy));
  armRow("Opened breakdown pre (core items)", rateText(ed.openedBreakdownPre), rateText(wo.openedBreakdownPre));
  armRow("Opened breakdown post (core items)", rateText(ed.openedBreakdownPost), rateText(wo.openedBreakdownPost));
  armRow("Opened breakdown delayed (returners)", rateText(ed.openedBreakdownDelayed), rateText(wo.openedBreakdownDelayed));
  armRow("Mean main-coaching seconds_on_case", fracText(ed.meanMainSeconds), fracText(wo.meanMainSeconds));
  push();
  push("## Participants (de-identified)");
  push();
  push("| Label | Arm | Order | Status | Accepted | Pre SubHN | Post SubHN | SubHN Gain | Pre rev | Post rev | Rev Gain | Pre FA | Post FA | Delayed SubHN | Hours since post |");
  push("|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
  for (const p of report.participants) {
    push(
      `| ${p.displayLabel} | ${p.condition} | ${p.formOrder} | ${p.status}${p.incompleteReason ? ` (${p.incompleteReason})` : ""} | ${p.acceptedCount} | ${p.preSubgroupHnScore ?? "–"} | ${p.postSubgroupHnScore ?? "–"} | ${p.subgroupHnGain ?? "–"} | ${p.preReversalScore ?? "–"} | ${p.postReversalScore ?? "–"} | ${p.reversalGain ?? "–"} | ${p.preFalseAlarm ?? "–"} | ${p.postFalseAlarm ?? "–"} | ${p.delayedSubgroupHnScore ?? "–"} | ${p.hoursSincePost === null ? "–" : formatFracDecimal(p.hoursSincePost, 2)} |`,
    );
  }
  push();
  push("No p-values; exact fractions drive every flag. Simulated or real trajectories are never zero-filled.");
  return lines.join("\n");
}

export function runCli(argv: readonly string[]): number {
  const positional: string[] = [];
  let seed = DEFAULT_SEED;
  let resamples = DEFAULT_RESAMPLES;
  let json = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]!;
    if (arg === "--json") json = true;
    else if (arg === "--seed") {
      const raw = argv[i + 1];
      if (raw === undefined) fail("--seed requires a value");
      seed = parseNonNegativeInt(raw, "--seed");
      i += 1;
    } else if (arg === "--resamples") {
      const raw = argv[i + 1];
      if (raw === undefined) fail("--resamples requires a value");
      resamples = parseNonNegativeInt(raw, "--resamples");
      i += 1;
    } else if (arg.startsWith("--")) fail(`Unknown option ${arg}`);
    else positional.push(arg);
  }
  if (positional.length !== 2) {
    fail("Usage: npm run analyze -- export.csv enrollment.csv [--seed N] [--resamples N] [--json]");
  }
  const [exportPath, enrollmentPath] = positional;
  const exportText = readFileSync(exportPath!, "utf8");
  const enrollmentText = readFileSync(enrollmentPath!, "utf8");
  const report = analyzeCsv(exportText, enrollmentText, { seed, resamples });
  process.stdout.write(json ? `${serializeReport(report)}\n` : `${renderReportMarkdown(report)}\n`);
  return 0;
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  try {
    runCli(process.argv.slice(2));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    process.stderr.write(`Analysis failed: ${message}\n`);
    process.exitCode = 1;
  }
}
