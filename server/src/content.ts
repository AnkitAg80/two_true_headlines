import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import type {
  Case,
  CaseAnalysis,
  CasePattern,
  Cells,
  FixedCase,
  GameLevel,
  GameManifest,
  Level,
  PilotManifest,
  StudyForm,
} from "./types.js";

export interface LoadedContent {
  manifest: PilotManifest;
  cases: Map<string, Case>;
}

/** Raw case shape as authored in content/cases/*.json (mirrors content/src/types.ts). */
export interface RawCaseRecord {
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
  levels: Level[];
  commit: {
    question: string;
    metric: string;
    metric_kind: "count" | "rate";
    scope: "overall" | "by_level";
    focal_row: string | null;
    limitation_rationale:
      | "individual_observational"
      | "composition_weights"
      | "post_assignment_split"
      | "direct_descriptive";
    claimToEvaluate?: string;
  };
  answerKey: {
    comparison: "overall" | "by_level";
    numbers: [string, string];
    headline: number;
    limitation: number;
  };
  analysis?: {
    pattern?: CasePattern;
    misleading_headline_ids?: number[];
    splitVariable?: { label: string; postTreatment: boolean };
    explanation?: string;
    build?: { reachable: number; wins: number; min_swaps: number };
    [key: string]: unknown;
  };
  table?: Cells;
  start?: Cells;
  goal?: { type: "reversal"; winsEveryLevel: "A" | "B"; winsOverall: "A" | "B" };
  min_swaps?: number;
  solutions?: unknown;
  controlEnd?: Cells;
  splitVariable?: { label: string; postTreatment: boolean };
}

export interface RawManifest {
  content_version: string;
  protocol_version: string;
  consent_version?: string;
  study_close_at: string | number;
  forms: { A: string[]; B: string[]; D: string[] };
  main_case_id?: string;
  transfer_ids?: string[];
  transfer_case_ids?: string[];
  practice_ids?: string[];
  build_hints?: string[];
  delayed_gate_ms?: number;
  main_budget_ms?: number;
  game?: {
    content_version?: string;
    levels: Array<{
      level_id: string;
      name: string;
      puzzles: Array<{
        puzzle_id: string;
        case_ids: string[];
        hints?: boolean;
        hint_policy?: "enabled" | "disabled";
      }>;
    }>;
  };
}

export class ContentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ContentError";
  }
}

const DEFAULT_TRANSFERS = ["t1-hospitals", "t2-freethrows", "t3-tutoring"];
const DEFAULT_HINTS = [
  "Look at the group sizes. Which program has far more people in the highest-performing group?",
  "In the original table, the top group succeeds more often than the lower groups. What happens to a program's combined rate when most of its cases sit in that top group?",
  "Inside one program, totals stay locked. What happens to each group's rate when a pass and a fail trade places across groups?",
];

export function parseInstant(value: string | number, field: string): number {
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new ContentError(`invalid ${field}`);
    return Math.trunc(value);
  }
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) throw new ContentError(`invalid ${field}: ${value}`);
  return ms;
}

export function normalizeCase(raw: RawCaseRecord): Case {
  if (!raw || typeof raw.id !== "string" || !raw.id) throw new ContentError("case missing id");
  if (raw.kind !== "build" && raw.kind !== "transfer" && raw.kind !== "test") {
    throw new ContentError(`case ${raw.id}: invalid kind`);
  }
  if (raw.hypothetical !== true) throw new ContentError(`case ${raw.id}: hypothetical must be true`);
  const analysisIn = raw.analysis ?? {};
  const analysis: CaseAnalysis = {
    pattern: analysisIn.pattern,
    misleading_headline_ids: analysisIn.misleading_headline_ids,
    splitVariable: analysisIn.splitVariable,
    explanation: analysisIn.explanation,
    build: analysisIn.build,
  };
  const base = {
    id: raw.id,
    hypothetical: true as const,
    story: {
      ...raw.story,
      ...(raw.story.outcomeNouns ? { outcomeNouns: { ...raw.story.outcomeNouns } } : {}),
    },
    programs: { ...raw.programs },
    levels: raw.levels.map((l) => ({ ...l })),
    commit: { ...raw.commit },
    answerKey: {
      comparison: raw.answerKey.comparison,
      numbers: [raw.answerKey.numbers[0], raw.answerKey.numbers[1]] as [string, string],
      headline: raw.answerKey.headline,
      limitation: raw.answerKey.limitation,
    },
    analysis,
  };
  if (raw.kind === "build") {
    if (!raw.start || !raw.goal || typeof raw.min_swaps !== "number") {
      throw new ContentError(`build case ${raw.id}: missing start, goal or min_swaps`);
    }
    return {
      ...base,
      kind: "build",
      start: raw.start,
      goal: {
        type: "reversal",
        winsEveryLevel: raw.goal.winsEveryLevel,
        winsOverall: raw.goal.winsOverall,
      },
      solutions: Array.isArray(raw.solutions)
        ? (raw.solutions as { A: Record<string, number>; B: Record<string, number> }[])
        : undefined,
      min_swaps: raw.min_swaps,
      controlEnd: raw.controlEnd,
    };
  }
  if (!raw.table) throw new ContentError(`fixed case ${raw.id}: missing table`);
  const fixed: FixedCase = {
    ...base,
    kind: raw.kind,
    table: raw.table,
    splitVariable: raw.splitVariable ?? analysisIn.splitVariable,
  };
  return fixed;
}

export function normalizeGameManifest(
  raw: RawManifest,
  cases: Map<string, Case>,
): PilotManifest {
  const contentVersion = raw.content_version;
  if (!contentVersion) throw new ContentError("manifest missing content_version");
  if (!raw.protocol_version) throw new ContentError("manifest missing protocol_version");
  if (!raw.forms || !Array.isArray(raw.forms.A) || !Array.isArray(raw.forms.B) || !Array.isArray(raw.forms.D)) {
    throw new ContentError("manifest missing forms A/B/D");
  }
  const mainCaseId = raw.main_case_id ?? "main-coaching";
  const transferIds = raw.transfer_ids ?? raw.transfer_case_ids ?? DEFAULT_TRANSFERS;
  const practiceIds = raw.practice_ids ?? [mainCaseId, ...transferIds];
  const studyCloseAt = parseInstant(raw.study_close_at, "study_close_at");

  const allCaseIds = new Set<string>([
    ...raw.forms.A,
    ...raw.forms.B,
    ...raw.forms.D,
    ...practiceIds,
  ]);
  for (const id of allCaseIds) {
    if (!cases.has(id)) throw new ContentError(`manifest references unknown case ${id}`);
  }

  const rawGame = raw.game;
  const levels: GameLevel[] = [];
  if (rawGame) {
    for (const lvl of rawGame.levels) {
      const puzzles = lvl.puzzles.map((p) => {
        const firstCase = cases.get(p.case_ids[0] ?? "");
        const buildCase = p.case_ids
          .map((id) => cases.get(id))
          .find((c) => c && c.kind === "build");
        const minSwaps =
          (buildCase && buildCase.kind === "build" ? buildCase.min_swaps : undefined) ??
          (firstCase && firstCase.kind === "build" ? firstCase.min_swaps : undefined);
        const enabled = p.hint_policy ? p.hint_policy === "enabled" : p.hints === true;
        return {
          puzzle_id: p.puzzle_id,
          case_ids: [...p.case_ids],
          hint_policy: enabled ? ("enabled" as const) : ("disabled" as const),
          ...(minSwaps !== undefined ? { min_swaps: minSwaps } : {}),
        };
      });
      levels.push({ level_id: lvl.level_id, name: lvl.name, puzzles });
    }
  }

  const game: GameManifest = {
    content_version: rawGame?.content_version ?? contentVersion,
    levels,
  };

  return {
    content_version: contentVersion,
    protocol_version: raw.protocol_version,
    consent_version: raw.consent_version ?? "v0.4",
    study_close_at: studyCloseAt,
    forms: {
      A: [...raw.forms.A],
      B: [...raw.forms.B],
      D: [...raw.forms.D],
    },
    main_case_id: mainCaseId,
    transfer_ids: [...transferIds],
    practice_ids: [...practiceIds],
    build_hints: raw.build_hints && raw.build_hints.length ? [...raw.build_hints] : DEFAULT_HINTS,
    delayed_gate_ms: raw.delayed_gate_ms ?? 48 * 60 * 60 * 1000,
    main_budget_ms: raw.main_budget_ms ?? 600 * 1000,
    game,
  };
}

export function buildLoadedContent(rawManifest: RawManifest, rawCases: RawCaseRecord[]): LoadedContent {
  const cases = new Map<string, Case>();
  for (const raw of rawCases) {
    const kase = normalizeCase(raw);
    if (cases.has(kase.id)) throw new ContentError(`duplicate case id ${kase.id}`);
    cases.set(kase.id, kase);
  }
  const manifest = normalizeGameManifest(rawManifest, cases);
  if (!cases.has(manifest.main_case_id)) {
    throw new ContentError(`main case ${manifest.main_case_id} not found`);
  }
  // Game puzzles must reference known cases.
  for (const level of manifest.game.levels) {
    for (const puzzle of level.puzzles) {
      for (const id of puzzle.case_ids) {
        if (!cases.has(id)) throw new ContentError(`puzzle ${puzzle.puzzle_id} references unknown case ${id}`);
      }
    }
  }
  return { manifest, cases };
}

/** Load the private content pack from disk (never served statically). */
export function loadContentFromDisk(contentDir: string): LoadedContent {
  const manifestCandidates = [
    join(contentDir, "manifest.json"),
    join(contentDir, "data", "manifest.json"),
  ];
  const manifestPath = manifestCandidates.find((p) => existsSync(p));
  if (!manifestPath) throw new ContentError(`manifest.json not found in ${contentDir}`);
  const rawManifest = JSON.parse(readFileSync(manifestPath, "utf8")) as RawManifest;

  const rawCases: RawCaseRecord[] = [];
  const casesDir = join(contentDir, "cases");
  if (existsSync(casesDir)) {
    for (const file of readdirSync(casesDir).sort()) {
      if (!file.endsWith(".json")) continue;
      const parsed = JSON.parse(readFileSync(join(casesDir, file), "utf8")) as
        | RawCaseRecord
        | RawCaseRecord[]
        | { cases?: RawCaseRecord[] };
      if (Array.isArray(parsed)) rawCases.push(...parsed);
      else if (parsed && Array.isArray((parsed as { cases?: RawCaseRecord[] }).cases)) {
        rawCases.push(...((parsed as { cases: RawCaseRecord[] }).cases));
      } else {
        rawCases.push(parsed as RawCaseRecord);
      }
    }
  }
  if (!rawCases.length && Array.isArray((rawManifest as unknown as { cases?: RawCaseRecord[] }).cases)) {
    rawCases.push(...((rawManifest as unknown as { cases: RawCaseRecord[] }).cases));
  }
  if (!rawCases.length) throw new ContentError(`no case files found in ${casesDir}`);
  return buildLoadedContent(rawManifest, rawCases);
}

export function casePattern(kase: Case): CasePattern | null {
  const a = kase.analysis;
  if (!a) return null;
  if (a.pattern) return a.pattern;
  if (a.is_mediator) return "mediator";
  if (a.is_overall_correct) return "overall_correct";
  if (a.is_reversal) return "reversal";
  return null;
}

export function caseExplanation(kase: Case): string | null {
  const text = kase.analysis?.explanation;
  return typeof text === "string" && text.length > 0 ? text : null;
}

export function isMediator(kase: Case): boolean {
  return (
    casePattern(kase) === "mediator" ||
    kase.commit.limitation_rationale === "post_assignment_split"
  );
}

export function isOverallCorrect(kase: Case): boolean {
  const pattern = casePattern(kase);
  if (pattern) return pattern === "overall_correct";
  return kase.answerKey.comparison === "overall" && !isMediator(kase);
}

export function isReversal(kase: Case): boolean {
  const pattern = casePattern(kase);
  if (pattern) return pattern === "reversal";
  return kase.answerKey.comparison === "by_level" && !isMediator(kase);
}

/** All non-key headline indices on eligible overall-correct cases. */
export function misleadingHeadlineIds(kase: Case): number[] {
  const authored = kase.analysis?.misleading_headline_ids;
  if (Array.isArray(authored)) return [...authored];
  if (isOverallCorrect(kase)) {
    return [0, 1, 2, 3].filter((i) => i !== kase.answerKey.headline);
  }
  return [];
}

export function isTestEligibleFalseAlarm(kase: Case): boolean {
  return kase.kind === "test" && isOverallCorrect(kase);
}

/** Public projection: only fields the browser may see before commitment. */
export interface PublicCase {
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
  levels: Level[];
  commit: {
    question: string;
    metric: string;
    metric_kind: "count" | "rate";
    claimToEvaluate: string | null;
  };
  start?: Cells;
  table?: Cells;
  objective?: { type: "reversal"; winsEveryLevel: "A" | "B"; winsOverall: "A" | "B" };
}

export function buildPublicCase(kase: Case): PublicCase {
  const projected: PublicCase = {
    id: kase.id,
    kind: kase.kind,
    hypothetical: true,
    story: {
      ...kase.story,
      ...(kase.story.outcomeNouns ? { outcomeNouns: { ...kase.story.outcomeNouns } } : {}),
    },
    programs: { ...kase.programs },
    levels: kase.levels.map((l) => ({ ...l })),
    commit: {
      question: kase.commit.question,
      metric: kase.commit.metric,
      metric_kind: kase.commit.metric_kind,
      claimToEvaluate: kase.commit.claimToEvaluate ?? null,
    },
  };
  if (kase.kind === "build") {
    projected.start = structuredClone(kase.start);
    projected.objective = {
      type: "reversal",
      winsEveryLevel: kase.goal.winsEveryLevel,
      winsOverall: kase.goal.winsOverall,
    };
  } else {
    projected.table = structuredClone(kase.table);
  }
  return projected;
}

export function caseStudyStep(phase: "pre" | "practice" | "post" | "delayed", formId: "" | StudyForm, kase: Case): boolean {
  if (phase === "practice") return formId === "" && kase.kind !== "test";
  return formId !== "" && kase.kind === "test";
}
