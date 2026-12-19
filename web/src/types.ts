export type ProgramId = "A" | "B";

export type Cell = {
  passes: number;
  size: number;
};

/** Exact counts. Rates are n/d. Never store a rounded percentage here. */
export type Cells = {
  A: Record<string, Cell>;
  B: Record<string, Cell>;
};

export type CaseKind = "build" | "transfer" | "test";

export type Comparison = "overall" | "by_level";

export type OptionChoice = {
  token: string;
  label: string;
};

export type RowChoice = {
  id: string;
  label: string;
};

export type PublicCommit = {
  question: string;
  metric: string;
  metricKind: "count" | "rate";
  claimToEvaluate: string;
  headlineOptions: OptionChoice[];
  evidenceOptions: OptionChoice[];
  rows: RowChoice[];
};

export type PublicLevel = {
  id: string;
  label: string;
};

export type PublicCaseView = {
  id: string;
  kind: CaseKind;
  hypothetical: true;
  story: {
    outlet: string;
    draftHeadline: string;
    context: string;
    outcomeNouns?: { pass: string; fail: string };
  };
  programs: { A: string; B: string };
  levels: PublicLevel[];
  /** Replayed counts. Group rows may be present for builds; the UI hides them on fixed tables until breakdown. */
  table: Cells;
  start: Cells | null;
  /** Worked practice only. Absent for the editor arm and for every other case. */
  controlEnd: Cells | null;
  objective: string | null;
  commit: PublicCommit;
  last_seq: number;
  interactive: boolean;
  hintsEnabled: boolean;
  breakdownStartsClosed: boolean;
};

export type Condition = "editor" | "worked_example";
export type FormOrder = "A_B" | "B_A";
export type Phase = "pre" | "practice" | "post" | "delayed";
export type FormId = "A" | "B" | "D" | "";
export type NextStatus = "active" | "waiting" | "incomplete" | "delayed_missing" | "complete";
export type TerminalReason = "main_timeout" | "core_incomplete";

export type StudySessionResult = {
  session_id: string;
  /** Present when the server issued an anonymous code (open study link). Shown once. */
  participant_code?: string;
  condition: Condition;
  form_order: FormOrder;
};

export type NextView = {
  status: NextStatus;
  phase: Phase | null;
  form_id: FormId | null;
  case_id: string | null;
  last_seq: number;
  /** Optional 1-based position and size of the current phase, when the server provides them. */
  phase_index?: number;
  phase_count?: number;
  available_at: string | null;
  main_deadline_at: string | null;
  terminal_reason: TerminalReason | null;
  terminal_at: string | null;
};

export type MoveAction = {
  type: "move";
  program: ProgramId;
  passFrom: string;
  passTo: string;
};

export type Action =
  | { type: "case_open" }
  | MoveAction
  | { type: "undo" }
  | { type: "redo" }
  | { type: "reset" }
  | { type: "breakdown_open" }
  | { type: "hint_request" };

export type StudyEventRequest = {
  phase: Phase;
  case_id: string;
  expected_seq: number;
  request_id: string;
  actions: Action[];
};

export type GameEventRequest = {
  case_id: string;
  expected_seq: number;
  request_id: string;
  actions: Action[];
};

export type EventResult = {
  last_seq: number;
  state: Cells;
  rejected: { reason: string }[];
  hint: { id: string; text: string } | null;
  main_deadline_at: string | null;
};

export type CommitBody = {
  comparison: Comparison;
  numbers: [string, string];
  headline: string;
  limitation: string;
};

export type Stars = {
  right_call: boolean;
  on_your_own: boolean;
  looked_first: boolean;
};

export type Correction = {
  case_id: string;
  original: Cells;
  submitted: Cells;
  headlines: [string, string];
  explanation: string;
};

export type ResponseResult = {
  last_seq: number;
  outcome: "retry" | "accepted";
  message: string;
  correction: Correction | null;
  corrections: Correction[] | null;
  stars: Stars | null;
  next_case_id: string | null;
};

export type StudyResponseRequest = {
  phase: Phase;
  case_id: string;
  expected_seq: number;
  request_id: string;
  commit: CommitBody;
};

export type GameResponseRequest = {
  case_id: string;
  expected_seq: number;
  request_id: string;
  commit: CommitBody;
};

export type GameAction = "start" | "resume" | "demo" | "judge_demo";

export type GameSessionRequest =
  | { action: "start" }
  | { action: "resume"; resume_code: string }
  | { action: "demo" }
  | { action: "judge_demo" };

export type GameSessionResult = {
  player_id: string;
  mode: "coded" | "demo" | "judge_demo";
  /** Present only on the response that creates a coded player. */
  resume_code: string | null;
};

export type MapPuzzle = {
  puzzle_id: string;
  title: string;
  /** Omitted when progress lives in localStorage. */
  locked: boolean | null;
  complete: boolean | null;
  stars: Stars | null;
  active: boolean;
};

export type MapLevel = {
  level_id: string;
  name: string;
  puzzles: MapPuzzle[];
};

export type MapView = {
  content_version: string;
  progress_source: "server" | "client";
  levels: MapLevel[];
};

export type RunView = {
  run_id: string;
  puzzle_id: string;
  last_seq: number;
  story_index: number;
  story_count: number;
  case: PublicCaseView;
};

export type RunStart = RunView;

export interface ApiClient {
  readonly mode: "mock" | "live";
  health(): Promise<{ ok: true; study_open?: boolean }>;
  createStudySession(body: {
    participant_code: string;
    consent_version: string;
    consent_accepted: boolean;
  }): Promise<StudySessionResult>;
  studyNext(sessionId: string): Promise<NextView>;
  getCase(sessionId: string, caseId: string): Promise<PublicCaseView>;
  postStudyEvents(sessionId: string, body: StudyEventRequest): Promise<EventResult>;
  postStudyResponse(sessionId: string, body: StudyResponseRequest): Promise<ResponseResult>;
  createGameSession(body: GameSessionRequest): Promise<GameSessionResult>;
  gameMap(): Promise<MapView>;
  startRun(body: { puzzle_id: string; request_id: string; mode?: "judge_demo" }): Promise<RunStart>;
  getRun(runId: string): Promise<RunView>;
  postRunEvents(runId: string, body: GameEventRequest): Promise<EventResult>;
  postRunResponse(runId: string, body: GameResponseRequest): Promise<ResponseResult>;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}
