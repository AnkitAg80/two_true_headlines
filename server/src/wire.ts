import { caseExplanation } from "./content.js";
import type { AppContext } from "./context.js";
import type { Case, Cells, Program, State } from "./types.js";

export interface WireOptionChoice {
  token: string;
  label: string;
}

export interface WireRowChoice {
  id: string;
  label: string;
}

export interface WirePublicCaseView {
  id: string;
  kind: "build" | "transfer" | "test";
  hypothetical: true;
  story: {
    outlet: string;
    draftHeadline: string;
    context: string;
    outcomeNouns?: { pass: string; fail: string };
  };
  programs: { A: string; B: string };
  levels: { id: string; label: string }[];
  table: Cells;
  start: Cells | null;
  controlEnd: Cells | null;
  objective: string | null;
  commit: {
    question: string;
    metric: string;
    metricKind: "count" | "rate";
    claimToEvaluate: string;
    headlineOptions: WireOptionChoice[];
    evidenceOptions: WireOptionChoice[];
    rows: WireRowChoice[];
  };
  last_seq: number;
  interactive: boolean;
  hintsEnabled: boolean;
  breakdownStartsClosed: boolean;
}

export interface WireEventResult {
  last_seq: number;
  state: Cells;
  rejected: { reason: string }[];
  hint: { id: string; text: string } | null;
  main_deadline_at: string | null;
}

export interface WireCorrection {
  case_id: string;
  original: Cells;
  submitted: Cells;
  headlines: [string, string];
  explanation: string;
}

export interface WireStars {
  right_call: boolean;
  on_your_own: boolean;
  looked_first: boolean;
}

export interface WireResponseResult {
  last_seq: number;
  outcome: "retry" | "accepted";
  message: string;
  correction: WireCorrection | null;
  corrections: WireCorrection[] | null;
  stars: WireStars | null;
  next_case_id: string | null;
}

export function overallOnlyCells(cells: Cells): Cells {
  const sum = (row: Cells["A"]): { passes: number; size: number } => {
    let passes = 0;
    let size = 0;
    for (const c of Object.values(row)) {
      passes += c.passes;
      size += c.size;
    }
    return { passes, size };
  };
  return {
    A: { overall: sum(cells.A) },
    B: { overall: sum(cells.B) },
  };
}

export function redactGroupRows(state: State): State {
  return {
    programs: [...state.programs],
    levels: state.levels.map((l) => ({ ...l })),
    cells: overallOnlyCells(state.cells),
  };
}

export function buildObjectiveText(kase: Case): string | null {
  if (kase.kind !== "build") return null;
  const groupWinner = kase.programs[kase.goal.winsEveryLevel];
  const overallWinner = kase.programs[kase.goal.winsOverall];
  return `Move passes within each program so ${groupWinner} wins every group while ${overallWinner} still wins combined.`;
}

function pooledTotalsText(kase: Case, cells: Cells): { winner: Program; loser: Program; text: string } {
  const total = (p: Program) => {
    let passes = 0;
    let size = 0;
    for (const c of Object.values(cells[p])) {
      passes += c.passes;
      size += c.size;
    }
    return { passes, size };
  };
  const a = total("A");
  const b = total("B");
  const lhs = BigInt(a.passes) * BigInt(b.size);
  const rhs = BigInt(b.passes) * BigInt(a.size);
  const winner: Program = lhs >= rhs ? "A" : "B";
  const loser: Program = winner === "A" ? "B" : "A";
  const wt = winner === "A" ? a : b;
  const lt = loser === "A" ? a : b;
  return {
    winner,
    loser,
    text: `Combined, ${kase.programs[winner]} (${wt.passes}/${wt.size}) is ahead of ${kase.programs[loser]} (${lt.passes}/${lt.size}).`,
  };
}

export function makeWireCorrection(
  ctx: AppContext,
  kase: Case,
  original: Cells,
  submitted: Cells,
): WireCorrection {
  const rendered = ctx.engine.renderOptions(kase);
  const keyHeadline =
    rendered.headlineOptions[kase.answerKey.headline] ?? `See the ${kase.commit.metric} table.`;
  const pooled = pooledTotalsText(kase, submitted);
  const second =
    pooled.text !== keyHeadline
      ? pooled.text
      : `Each group compares ${kase.programs.A} and ${kase.programs.B} inside the same row.`;
  return {
    case_id: kase.id,
    original: structuredClone(original),
    submitted: structuredClone(submitted),
    headlines: [keyHeadline, second],
    explanation: caseExplanation(kase) ?? "",
  };
}

export function buildPublicCaseView(params: {
  kase: Case;
  table: Cells;
  controlEnd: Cells | null;
  headlineOptions: WireOptionChoice[];
  evidenceOptions: WireOptionChoice[];
  lastSeq: number;
  interactive: boolean;
  hintsEnabled: boolean;
}): WirePublicCaseView {
  const { kase, table, controlEnd, headlineOptions, evidenceOptions, lastSeq, interactive, hintsEnabled } =
    params;
  return {
    id: kase.id,
    kind: kase.kind,
    hypothetical: true,
    story: {
      outlet: kase.story.outlet,
      draftHeadline: kase.story.draftHeadline,
      context: kase.story.context,
      ...(kase.story.outcomeNouns ? { outcomeNouns: { ...kase.story.outcomeNouns } } : {}),
    },
    programs: {
      A: kase.programs.A,
      B: kase.programs.B,
    },
    levels: kase.levels.map((l) => ({ id: l.id, label: l.label })),
    table: structuredClone(table),
    start: kase.kind === "build" ? structuredClone(kase.start) : null,
    controlEnd: controlEnd ? structuredClone(controlEnd) : null,
    objective: buildObjectiveText(kase),
    commit: {
      question: kase.commit.question,
      metric: kase.commit.metric,
      metricKind: kase.commit.metric_kind,
      claimToEvaluate: kase.commit.claimToEvaluate ?? "",
      headlineOptions,
      evidenceOptions,
      rows: [
        ...kase.levels.map((l) => ({ id: l.id, label: l.label })),
        { id: "overall", label: "Combined" },
      ],
    },
    last_seq: lastSeq,
    interactive,
    hintsEnabled,
    breakdownStartsClosed: kase.kind !== "build",
  };
}
