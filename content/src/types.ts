export type ProgramId = "A" | "B";
export type Kind = "build" | "transfer" | "test";
export type MetricKind = "count" | "rate";
export type Scope = "overall" | "by_level";
export type Rationale =
  | "individual_observational"
  | "composition_weights"
  | "post_assignment_split"
  | "direct_descriptive";
export type Pattern = "reversal" | "overall_correct" | "mediator" | "consistent_winner";

export interface LevelDef {
  id: string;
  label: string;
}

export interface Cell {
  passes: number;
  size: number;
}

export interface Cells {
  A: Record<string, Cell>;
  B: Record<string, Cell>;
}

export interface AnswerKey {
  comparison: Scope;
  numbers: [string, string];
  headline: 0 | 1 | 2 | 3;
  limitation: 0 | 1 | 2 | 3;
}

export interface CaseRecord {
  id: string;
  kind: Kind;
  hypothetical: true;
  story: {
    outlet: string;
    draftHeadline: string;
    context: string;
    outcomeNouns?: { pass: string; fail: string };
  };
  programs: { A: string; B: string };
  levels: LevelDef[];
  commit: {
    question: string;
    metric: string;
    metric_kind: MetricKind;
    scope: Scope;
    focal_row: string | null;
    limitation_rationale: Rationale;
    claimToEvaluate: string;
  };
  answerKey: AnswerKey;
  analysis: {
    pattern: Pattern;
    misleading_headline_ids?: number[];
    splitVariable?: { label: string; postTreatment: true };
    explanation?: string;
    build?: { reachable: number; wins: number; min_swaps: number };
  };
  table?: Cells;
  start?: Cells;
  goal?: { type: "reversal"; winsEveryLevel: "A"; winsOverall: "B" };
  min_swaps?: number;
  controlEnd?: Cells;
}

export interface Manifest {
  content_version: string;
  protocol_version: string;
  study_close_at: string;
  forms: { A: string[]; B: string[]; D: string[] };
  main_case_id: string;
  transfer_ids: string[];
  practice_ids: string[];
  build_hints: [string, string, string];
  game: {
    levels: Array<{
      level_id: string;
      name: string;
      puzzles: Array<{ puzzle_id: string; case_ids: string[]; hints: boolean }>;
    }>;
  };
}
