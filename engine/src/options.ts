import { compareFractions } from "./fractions";
import { rates } from "./state";
import { PROGRAMS, type Case, type Cells, type Program, type RenderedOptions } from "./types";
import { assertValidCase, EngineError } from "./validation";

/**
 * The four fixed limitation labels from levels.md §4. Each is exactly 62
 * characters. Canonical order; the server shuffles after generation.
 */
export const EVIDENCE_OPTIONS: readonly [string, string, string, string] = [
  "Observed results cannot establish a benefit for an individual.",
  "Different group sizes change the weights in the pooled result.",
  "Splitting after assignment can compromise the fair comparison.",
  "The recorded totals answer this descriptive question directly.",
];

export const EVIDENCE_OPTION_LENGTH = 62;

function assertRenderableMetric(metricValue: unknown): string {
  if (typeof metricValue !== "string") {
    throw new EngineError("invalid_metric", "commit.metric must be a string");
  }
  const metric = metricValue.trim();
  if (metric.length === 0) {
    throw new EngineError("invalid_metric", "commit.metric must not be empty");
  }
  if (/[0-9]/.test(metric) || metric.includes("%")) {
    throw new EngineError("invalid_metric", "rendered options must not contain figures or percentages");
  }
  return metric;
}

/**
 * Scored tables must have a strict winner in every group and overall, and
 * the group winner must be the same program in every group. Intermediate
 * build states are never passed here.
 */
function assertConsistentGroupWinners(caseValue: Case): void {
  const table = caseValue.kind === "build" ? caseValue.start : caseValue.table;
  const exact = rates({
    programs: [...PROGRAMS],
    levels: caseValue.levels.map((level) => ({ id: level.id, label: level.label })),
    cells: {
      A: Object.fromEntries(
        Object.entries(table.A).map(([id, cell]) => [id, { size: cell.size, passes: cell.passes }]),
      ),
      B: Object.fromEntries(
        Object.entries(table.B).map(([id, cell]) => [id, { size: cell.size, passes: cell.passes }]),
      ),
    },
  });

  const groupWinners = new Set<Program>();
  for (const level of caseValue.levels) {
    const a = exact.perLevel.A[level.id];
    const b = exact.perLevel.B[level.id];
    if (!a || !b) throw new EngineError("invalid_case", `missing rates for group ${level.id}`);
    const comparison = compareFractions(a, b);
    if (comparison === 0) {
      throw new EngineError("mixed_winners", `group ${level.id} has a tied rate`);
    }
    groupWinners.add(comparison > 0 ? "A" : "B");
  }

  if (groupWinners.size !== 1) {
    throw new EngineError("mixed_winners", "scored tables require one strict group winner across all groups");
  }

  const overallComparison = compareFractions(exact.overall.A, exact.overall.B);
  if (overallComparison === 0) {
    throw new EngineError("mixed_winners", "scored tables require a strict overall winner");
  }
}

/**
 * Generate headlineOptions and evidenceOptions from levels.md §4 in
 * canonical index order. No answer flags, data values or ordering
 * randomness. The server shuffles each list independently.
 */
function throwIfInconsistentRows(table: Cells): void {
  const aKeys = Object.keys(table.A).sort();
  const bKeys = Object.keys(table.B).sort();
  if (aKeys.length === 0 || aKeys.join(",") !== bKeys.join(",")) return;
  const winners = new Set<"A" | "B">();
  for (const id of aKeys) {
    const a = table.A[id];
    const b = table.B[id];
    if (!a || !b || a.size <= 0 || b.size <= 0) return;
    const comparison = compareFractions({ n: a.passes, d: a.size }, { n: b.passes, d: b.size });
    if (comparison === 0) {
      throw new EngineError("mixed_winners", `group ${id} has a tied rate`);
    }
    winners.add(comparison > 0 ? "A" : "B");
  }
  if (winners.size !== 1) {
    throw new EngineError("mixed_winners", "scored tables require one strict group winner across all groups");
  }
}

export function renderOptions(caseValue: Case): RenderedOptions {
  const table: Cells = caseValue.kind === "build" ? caseValue.start : caseValue.table;
  throwIfInconsistentRows(table);
  assertValidCase(caseValue);

  const commit = caseValue.commit;
  if (!commit || typeof commit !== "object") {
    throw new EngineError("invalid_commit_config", "case.commit is required to render options");
  }
  const metric = assertRenderableMetric(commit.metric);
  if (commit.metric_kind !== "count" && commit.metric_kind !== "rate") {
    throw new EngineError("invalid_commit_config", "commit.metric_kind must be count or rate");
  }

  assertConsistentGroupWinners(caseValue);

  const headlineOptions: [string, string, string, string] = [
    `A had the higher ${metric} when combined.`,
    `B had the higher ${metric} when combined.`,
    `A had the higher ${metric} in each group.`,
    `B had the higher ${metric} in each group.`,
  ];

  if (new Set(headlineOptions).size !== 4) {
    throw new EngineError("invalid_options", "headline options must be four distinct labels");
  }
  if (new Set(EVIDENCE_OPTIONS).size !== 4) {
    throw new EngineError("invalid_options", "evidence options must be four distinct labels");
  }

  return {
    headlineOptions,
    evidenceOptions: EVIDENCE_OPTIONS,
  };
}
