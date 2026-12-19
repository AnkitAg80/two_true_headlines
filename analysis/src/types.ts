import type { Frac } from "./rational.js";

export type Condition = "editor" | "worked_example";
export type FormOrder = "A_B" | "B_A";
export type StudyPhase = "pre" | "practice" | "post" | "delayed";
export type FormId = "" | "A" | "B" | "D";
export type ComparisonChoice = "overall" | "by_level";
export type EnrollmentStatus =
  | "active"
  | "waiting"
  | "incomplete"
  | "delayed_missing"
  | "complete";
export type IncompleteReason = "" | "main_timeout" | "core_incomplete";

export interface ExportRow {
  readonly session_id: string;
  readonly condition: Condition;
  readonly form_order: FormOrder;
  readonly content_version: string;
  readonly protocol_version: string;
  readonly phase: StudyPhase;
  readonly form_id: FormId;
  readonly case_id: string;
  readonly comparison: ComparisonChoice;
  readonly numbers: string;
  readonly headline: number;
  readonly limitation: number;
  readonly score_comparison: 0 | 1;
  readonly score_numbers: 0 | 1;
  readonly score_headline: 0 | 1;
  readonly score_limitation: 0 | 1;
  readonly total: number;
  readonly is_reversal: 0 | 1;
  readonly is_overall_correct: 0 | 1;
  readonly is_mediator: 0 | 1;
  readonly false_alarm: 0 | 1 | null;
  readonly opened_breakdown: 0 | 1 | null;
  readonly seconds_on_case: Frac | null;
  readonly seconds_to_goal: Frac | null;
  readonly moves_to_goal: number | null;
  readonly moves: number | null;
  readonly rejected_moves: number | null;
  readonly resets: number | null;
  readonly hints: number | null;
  readonly hours_since_post: Frac | null;
}

export interface EnrollmentRow {
  readonly session_id: string;
  readonly condition: Condition;
  readonly form_order: FormOrder;
  readonly content_version: string;
  readonly protocol_version: string;
  readonly snapshot_at: string;
  readonly status: EnrollmentStatus;
  readonly main_deadline_at: string | null;
  readonly incomplete_at: string | null;
  readonly incomplete_reason: IncompleteReason;
  readonly post_done_at: string | null;
  readonly delayed_done_at: string | null;
  readonly accepted_count: number;
}

export interface BootstrapInterval {
  readonly seed: number;
  readonly resamples: number;
  readonly low: Frac;
  readonly high: Frac;
  readonly lowNumber: number;
  readonly highNumber: number;
}

export interface RateMetric {
  readonly numerator: number;
  readonly denominator: number;
  readonly rate: Frac | null;
}

export interface ParticipantTrajectory {
  readonly displayLabel: string;
  readonly sessionId: string;
  readonly condition: Condition;
  readonly formOrder: FormOrder;
  readonly status: EnrollmentStatus;
  readonly incompleteReason: IncompleteReason;
  readonly acceptedCount: number;
  readonly isCoreCompleter: boolean;
  readonly isDelayedCompleter: boolean;
  readonly preReversalScore: number | null;
  readonly postReversalScore: number | null;
  readonly reversalGain: number | null;
  readonly preOverallScore: number | null;
  readonly postOverallScore: number | null;
  readonly preSubgroupSameScore: number | null;
  readonly postSubgroupSameScore: number | null;
  readonly preFalseAlarm: 0 | 1 | null;
  readonly postFalseAlarm: 0 | 1 | null;
  readonly practiceMediatorScore: number | null;
  readonly practiceMediatorOverallCorrect: 0 | 1 | null;
  readonly delayedReversalScore: number | null;
  readonly delayedOverallScore: number | null;
  readonly delayedMediatorScore: number | null;
  readonly delayedMediatorOverallCorrect: 0 | 1 | null;
  readonly delayedFalseAlarm: 0 | 1 | null;
  readonly hoursSincePost: Frac | null;
  readonly openedBreakdownPre: RateMetric;
  readonly openedBreakdownPost: RateMetric;
  readonly openedBreakdownDelayed: RateMetric;
  readonly mainSeconds: Frac | null;
  readonly mainMoves: number | null;
  readonly mainMovesToGoal: number | null;
  readonly mainResets: number | null;
}

export interface ArmSummary {
  readonly condition: Condition;
  readonly enrolled: number;
  readonly coreCompleters: number;
  readonly delayedCompleters: number;
  readonly activePending: number;
  readonly waitingDelayed: number;
  readonly delayedMissing: number;
  readonly incompleteTotal: number;
  readonly mainTimeout: number;
  readonly coreIncomplete: number;
  readonly zeroResponseEnrolled: number;
  readonly delayedReturnRate: RateMetric;
  readonly meanPreReversal: Frac | null;
  readonly meanPostReversal: Frac | null;
  readonly meanReversalGain: Frac | null;
  readonly reversalGainCi95: BootstrapInterval | null;
  readonly meanPreSubgroupSame: Frac | null;
  readonly meanPostSubgroupSame: Frac | null;
  readonly preFalseAlarmRate: RateMetric;
  readonly postFalseAlarmRate: RateMetric;
  readonly delayedFalseAlarmRate: RateMetric;
  readonly falseAlarmPreToPostDelta: Frac | null;
  readonly practiceMediatorMeanScore: Frac | null;
  readonly practiceMediatorOverallAccuracy: RateMetric;
  readonly delayedReversalMean: Frac | null;
  readonly delayedMediatorMeanScore: Frac | null;
  readonly delayedMediatorOverallAccuracy: RateMetric;
  readonly openedBreakdownPre: RateMetric;
  readonly openedBreakdownPost: RateMetric;
  readonly openedBreakdownDelayed: RateMetric;
  readonly meanMainSeconds: Frac | null;
}

export interface DecisionFlags {
  readonly underpoweredCore: boolean;
  readonly coreCompletersTotal: number;
  readonly delayedCompletersTotal: number;
  readonly overallDelayedReturnRate: RateMetric;
  readonly delayedRetentionUntested: boolean;
  readonly noEditorAdvantage: boolean | null;
  readonly editorMinusControlGain: Frac | null;
  readonly editorMinusControlGainCi95: BootstrapInterval | null;
  readonly learnedBlindSuspicion: boolean | null;
  readonly editorFalseAlarmDelta: Frac | null;
  readonly timeOnTaskConfound: boolean | null;
  readonly slowerArm: Condition | null;
  readonly timingRatio: Frac | null;
  readonly reportMode: "full" | "immediate_only" | "usability_only";
}

export interface AnalyzeOptions {
  readonly seed?: number;
  readonly resamples?: number;
}

export interface AnalysisReport {
  readonly snapshotAt: string;
  readonly contentVersion: string;
  readonly protocolVersion: string;
  readonly seed: number;
  readonly resamples: number;
  readonly totalEnrolled: number;
  readonly totalResponses: number;
  readonly arms: {
    readonly editor: ArmSummary;
    readonly worked_example: ArmSummary;
  };
  readonly decisions: DecisionFlags;
  readonly participants: readonly ParticipantTrajectory[];
}

export interface BookingCheckResult {
  readonly valid: boolean;
  readonly coreStartUtc: string;
  readonly earliestDelayedStartUtc: string;
  readonly requiredFinishUtc: string;
  readonly studyCloseUtc: string;
  readonly slackMs: number;
}
