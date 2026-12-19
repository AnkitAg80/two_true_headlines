/**
 * Shared engine types for Two True Headlines.
 *
 * These types mirror the frozen contracts in docs/architecture.md,
 * docs/data_model.md and docs/levels.md. The engine is pure: no I/O,
 * randomness, wall clock, database or model.
 */

export const PROGRAMS = ["A", "B"] as const;

export type Program = (typeof PROGRAMS)[number];

export type Comparison = "overall" | "by_level";

export type MetricKind = "count" | "rate";

export type LimitationRationale =
  | "individual_observational"
  | "composition_weights"
  | "post_assignment_split"
  | "direct_descriptive";

/** A table group. `id` must not contain a dot and must not be `overall`. */
export interface Level {
  id: string;
  label: string;
}

export interface Cell {
  /** Positive safe integer. */
  size: number;
  /** Integer from zero through size. */
  passes: number;
}

/** cells[program][level_id] */
export type Cells = Record<Program, Record<string, Cell>>;

export interface State {
  programs: readonly Program[];
  levels: readonly Level[];
  cells: Cells;
}

/** Exact fraction. `n` is the numerator (passes), `d` the denominator (size). */
export interface Fraction {
  n: number;
  d: number;
}

export interface Rates {
  perLevel: Record<Program, Record<string, Fraction>>;
  overall: Record<Program, Fraction>;
}

export interface Move {
  program: Program;
  passFrom: string;
  passTo: string;
}

export type MoveFailureReason =
  | "unknown_program"
  | "unknown_level"
  | "same_level"
  | "no_pass"
  | "no_failure";

export type MoveResult =
  | { ok: true; state: State }
  | { ok: false; reason: MoveFailureReason };

export interface Goal {
  type: "reversal";
  winsEveryLevel: Program;
  winsOverall: Program;
}

export interface GoalCheck {
  met: boolean;
  perLevel: Record<string, boolean>;
  overallHolds: boolean;
}

/**
 * A cell reference is `program.level_id` or `program.overall`.
 * `overall` is reserved and level IDs may not contain a dot.
 */
export type CellRef = string;

export interface Commit {
  comparison: Comparison;
  numbers: readonly [CellRef, CellRef];
  headline: number;
  limitation: number;
}

export interface AnswerKey {
  comparison: Comparison;
  numbers: readonly [CellRef, CellRef];
  headline: number;
  limitation: number;
}

export interface CommitScore {
  comparison: 0 | 1;
  numbers: 0 | 1;
  headline: 0 | 1;
  limitation: 0 | 1;
  total: number;
}

export interface CaseStory {
  outlet: string;
  draftHeadline: string;
  context: string;
}

export interface CasePrograms {
  A: string;
  B: string;
}

export interface CommitConfig {
  question: string;
  metric: string;
  metric_kind: MetricKind;
  scope: Comparison;
  focal_row: string | null;
  limitation_rationale: LimitationRationale;
  claimToEvaluate?: string;
}

export interface CaseAnalysis {
  is_reversal?: boolean;
  is_overall_correct?: boolean;
  is_mediator?: boolean;
  misleading_headline_ids?: readonly number[];
}

export interface CaseBase {
  id: string;
  kind: "build" | "transfer" | "test";
  hypothetical: true;
  story: CaseStory;
  programs: CasePrograms;
  levels: readonly Level[];
  commit: CommitConfig;
  answerKey: AnswerKey;
  analysis?: CaseAnalysis;
}

/** Server-only generated pass vector. */
export type PassVector = Record<Program, Record<string, number>>;

export interface BuildCase extends CaseBase {
  kind: "build";
  start: Cells;
  goal: Goal;
  solutions?: readonly PassVector[];
  min_swaps: number;
  controlEnd?: Cells;
}

export interface FixedCase extends CaseBase {
  kind: "transfer" | "test";
  table: Cells;
  splitVariable?: {
    label: string;
    postTreatment: boolean;
  };
}

export type Case = BuildCase | FixedCase;

export interface RenderedOptions {
  headlineOptions: readonly [string, string, string, string];
  evidenceOptions: readonly [string, string, string, string];
}

export type Condition = "editor" | "worked_example";

export type EventType =
  | "case_open"
  | "move"
  | "move_rejected"
  | "undo"
  | "redo"
  | "reset"
  | "breakdown_open"
  | "hint_request"
  | "hint_shown"
  | "attempt_rejected"
  | "commit_submit";

/**
 * One ordered event in a case log. `ts` is a UTC epoch millisecond value.
 * `goalMet` is the internal first-goal flag that shares the triggering
 * event's timestamp and sequence; it is never a separate event.
 */
export interface EngineEvent {
  seq: number;
  ts: number;
  type: EventType;
  move?: Move;
  hintId?: string;
  reason?: string;
  goalMet?: boolean;
}

export interface ReplayResult {
  state: State;
  /** Prior cell tables only. Levels and program order stay on `state`. */
  undo: readonly Cells[];
  redo: readonly Cells[];
}

export interface CaseMetrics {
  moves: number;
  rejected_moves: number;
  resets: number;
  hints: number;
  seconds_on_case: number | null;
  moves_to_goal: number | null;
  seconds_to_goal: number | null;
  opened_breakdown: boolean;
}

export interface Hint {
  id: string;
  text: string;
}

export interface HintSettings {
  enabled: boolean;
}

export interface GamePuzzle {
  puzzle_id: string;
  case_ids: readonly string[];
  hint_policy: "enabled" | "disabled";
  /** Present on the six build puzzles; absent on read/final puzzles. */
  min_swaps?: number;
}

export interface StoryResult {
  case_id: string;
  /** First accepted commit score, 0-4, or null when unfinished. */
  first_score: number | null;
  /** Hints shown before first completion. */
  hints: number;
  /** True when the breakdown was opened before the accepted submission. */
  opened_breakdown: boolean;
  /** Accepted swaps through the first goal; required on builds. */
  moves_to_goal?: number | null;
  /** Required on builds; false means the goal was lost before acceptance. */
  goal_reached?: boolean;
}

export interface StarAward {
  right_call: boolean;
  on_your_own: boolean;
  looked_first: boolean;
}

export interface GameLevel {
  level_id: string;
  name: string;
  puzzles: readonly GamePuzzle[];
}

export interface GameManifest {
  content_version: string;
  levels: readonly GameLevel[];
}

export interface CompletionSet {
  content_version: string;
  puzzle_ids: readonly string[];
}
