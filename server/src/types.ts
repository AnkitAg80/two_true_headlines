/**
 * Server-side domain types for Two True Headlines.
 *
 * These mirror the frozen contracts in docs/architecture.md, docs/data_model.md,
 * docs/levels.md and the exported types of @tth/engine. The server is the only
 * place that reads the private content pack (cases + manifest); the engine stays
 * pure and deterministic.
 */

export const PROGRAMS = ["A", "B"] as const;
export type Program = (typeof PROGRAMS)[number];

export type Condition = "editor" | "worked_example";
export type FormOrder = "A_B" | "B_A";
export type StudyForm = "A" | "B" | "D";
export type StudyPhase = "pre" | "practice" | "post" | "delayed";
export type Comparison = "overall" | "by_level";
export type MetricKind = "count" | "rate";
export type LimitationRationale =
  | "individual_observational"
  | "composition_weights"
  | "post_assignment_split"
  | "direct_descriptive";
export type CasePattern = "reversal" | "overall_correct" | "mediator" | "consistent_winner";

export interface Level {
  id: string;
  label: string;
}

export interface Cell {
  passes: number;
  size: number;
}

export type Cells = Record<Program, Record<string, Cell>>;

export interface State {
  programs: readonly Program[];
  levels: readonly Level[];
  cells: Cells;
}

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

/** `program.level_id` or `program.overall`. */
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
  outcomeNouns?: { pass: string; fail: string };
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
  pattern?: CasePattern;
  /** Compatibility aliases accepted from hand-written fixtures. */
  is_reversal?: boolean;
  is_overall_correct?: boolean;
  is_mediator?: boolean;
  misleading_headline_ids?: readonly number[];
  splitVariable?: { label: string; postTreatment: boolean };
  explanation?: string;
  build?: { reachable: number; wins: number; min_swaps: number };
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

export interface PassVector {
  A: Record<string, number>;
  B: Record<string, number>;
}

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
  splitVariable?: { label: string; postTreatment: boolean };
}

export type Case = BuildCase | FixedCase;

export interface RenderedOptions {
  headlineOptions: readonly [string, string, string, string];
  evidenceOptions: readonly [string, string, string, string];
}

export type ClientEventType =
  | "case_open"
  | "move"
  | "undo"
  | "redo"
  | "reset"
  | "breakdown_open"
  | "hint_request";

export type StoredEventType =
  | "case_open"
  | "move"
  | "move_rejected"
  | "undo"
  | "redo"
  | "reset"
  | "breakdown_open"
  | "hint_shown"
  | "attempt_rejected"
  | "commit_submit";

export interface EngineEvent {
  seq: number;
  ts: number;
  type: StoredEventType | "hint_request";
  move?: Move;
  hintId?: string;
  reason?: string;
  goalMet?: boolean;
}

export interface ReplayResult {
  state: State;
  undo: readonly State[];
  redo: readonly State[];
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

export interface GamePuzzle {
  puzzle_id: string;
  case_ids: readonly string[];
  hint_policy: "enabled" | "disabled";
  min_swaps?: number;
}

export interface StoryResult {
  case_id: string;
  first_score: number | null;
  hints: number;
  opened_breakdown: boolean;
  moves_to_goal?: number | null;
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

/**
 * The engine operations the server depends on. Mirrors architecture.md §1.
 * `engine.ts` binds this port to @tth/engine.
 */
export interface EngineApi {
  initialState(kase: Case): State;
  rates(state: State): Rates;
  applyMove(state: State, move: Move): MoveResult;
  checkGoal(state: State, goal: Goal): GoalCheck;
  renderOptions(kase: Case): RenderedOptions;
  awardStars(puzzle: GamePuzzle, results: readonly StoryResult[]): StarAward;
  unlockedLevels(manifest: GameManifest, completions: CompletionSet): string[];
  scoreCommit(commit: Commit, answerKey: AnswerKey): CommitScore;
  selectHint(state: State, history: readonly string[]): Hint | string | null;
  replay(kase: Case, condition: Condition, events: readonly EngineEvent[]): ReplayResult;
  metrics(events: readonly EngineEvent[]): CaseMetrics;
}

/** Private study manifest (pilot settings are frozen at enrollment). */
export interface PilotManifest {
  content_version: string;
  protocol_version: string;
  consent_version: string;
  study_close_at: number;
  forms: Record<StudyForm, readonly string[]>;
  main_case_id: string;
  transfer_ids: readonly string[];
  practice_ids: readonly string[];
  build_hints: readonly string[];
  delayed_gate_ms: number;
  main_budget_ms: number;
  game: GameManifest;
}

export interface StudyStep {
  phase: StudyPhase;
  form_id: "" | StudyForm;
  case_id: string;
  /** 0-based position inside the phase. */
  step_index: number;
  step_count: number;
  is_main: boolean;
  is_test: boolean;
}

export type SessionStatus = "active" | "waiting" | "incomplete" | "delayed_missing" | "complete";

export interface NextInfo {
  status: SessionStatus;
  phase: StudyPhase | null;
  form_id: "" | StudyForm | null;
  case_id: string | null;
  last_seq: number;
  available_at: string | null;
  main_deadline_at: string | null;
  terminal_reason: "main_timeout" | "core_incomplete" | null;
  terminal_at: string | null;
}

export interface StudySessionRow {
  id: string;
  participant_code_hash: string;
  consent_version: string;
  consent_at: number;
  content_version: string;
  protocol_version: string;
  block: number;
  slot: number;
  test_order_json: string;
  created_at: number;
  main_deadline_at: number | null;
  incomplete_at: number | null;
  incomplete_reason: "main_timeout" | "core_incomplete" | null;
  post_done_at: number | null;
  delayed_done_at: number | null;
  condition: Condition;
  form_order: FormOrder;
}

export interface StoredEventRow {
  session_id: string;
  seq: number;
  phase: StudyPhase;
  case_id: string;
  ts: number;
  type: StoredEventType;
  payload: string;
  request_id: string;
  goal_met: number;
}

export interface OptionRow {
  session_id: string;
  case_id: string;
  field: "headline" | "limitation";
  display_position: number;
  token: string;
  canonical_index: number;
}

export interface ResponseRow {
  session_id: string;
  phase: StudyPhase;
  case_id: string;
  submit_seq: number;
  commit_json: string;
  item_scores: string;
  total: number;
  opened_breakdown: number;
  submitted_at: number;
}

export interface GameEventRow {
  run_id: string;
  seq: number;
  case_id: string;
  ts: number;
  type: StoredEventType;
  payload: string;
  request_id: string;
  goal_met: number;
}

export interface GameOptionRow {
  run_id: string;
  case_id: string;
  field: "headline" | "limitation";
  display_position: number;
  token: string;
  canonical_index: number;
}

export interface GameResponseRow {
  run_id: string;
  case_id: string;
  submit_seq: number;
  commit_json: string;
  item_scores: string;
  total: number;
  opened_breakdown: number;
  submitted_at: number;
}

export interface GameRunRow {
  run_id: string;
  player_id: string;
  content_version: string;
  puzzle_id: string;
  status: "active" | "completed";
  created_at: number;
  completed_at: number | null;
  last_seq: number;
}

export interface DemoRunBucket extends GameRunRow {
  demo_session_id: string;
  judge_demo: boolean;
  last_activity_at: number;
  events: GameEventRow[];
  options: GameOptionRow[];
  responses: GameResponseRow[];
}
