/**
 * Contract-faithful local engine used while @tth/engine is still landing.
 *
 * It implements exactly the architecture.md §1 semantics the server needs so
 * the backend can be built and tested in parallel. `engine.ts` switches to the
 * real @tth/engine package as soon as its index is exported.
 */
import type {
  AnswerKey,
  Case,
  CaseMetrics,
  Cells,
  Commit,
  CommitScore,
  CompletionSet,
  Condition,
  EngineApi,
  EngineEvent,
  Fraction,
  GameManifest,
  GamePuzzle,
  Goal,
  GoalCheck,
  Hint,
  Move,
  MoveResult,
  Program,
  Rates,
  RenderedOptions,
  ReplayResult,
  StarAward,
  State,
  StoryResult,
} from "./types.js";

const PROGRAMS: readonly Program[] = ["A", "B"];

function cloneCells(cells: Cells): Cells {
  return {
    A: Object.fromEntries(Object.entries(cells.A).map(([k, v]) => [k, { ...v }])),
    B: Object.fromEntries(Object.entries(cells.B).map(([k, v]) => [k, { ...v }])),
  };
}

function cloneState(state: State): State {
  return {
    programs: [...state.programs],
    levels: state.levels.map((l) => ({ ...l })),
    cells: cloneCells(state.cells),
  };
}

function initialState(kase: Case): State {
  const base: State = {
    programs: [...PROGRAMS],
    levels: kase.levels.map((l) => ({ ...l })),
    cells: cloneCells(kase.kind === "build" ? kase.start : kase.table),
  };
  return base;
}

function rates(state: State): Rates {
  const perLevel: Record<Program, Record<string, Fraction>> = { A: {}, B: {} };
  const overall: Record<Program, Fraction> = {
    A: { n: 0, d: 0 },
    B: { n: 0, d: 0 },
  };
  for (const program of PROGRAMS) {
    for (const level of state.levels) {
      const cell = state.cells[program][level.id];
      perLevel[program][level.id] = { n: cell.passes, d: cell.size };
      overall[program].n += cell.passes;
      overall[program].d += cell.size;
    }
  }
  return { perLevel, overall };
}

function cmpRate(a: Fraction, b: Fraction): number {
  if (a.d === 0 || b.d === 0) return 0;
  const left = BigInt(a.n) * BigInt(b.d);
  const right = BigInt(b.n) * BigInt(a.d);
  return left > right ? 1 : left < right ? -1 : 0;
}

function applyMove(state: State, move: Move): MoveResult {
  if (move.program !== "A" && move.program !== "B") {
    return { ok: false, reason: "unknown_program" };
  }
  const ids = new Set(state.levels.map((l) => l.id));
  if (!ids.has(move.passFrom) || !ids.has(move.passTo)) {
    return { ok: false, reason: "unknown_level" };
  }
  if (move.passFrom === move.passTo) {
    return { ok: false, reason: "same_level" };
  }
  const next = cloneState(state);
  const from = next.cells[move.program][move.passFrom];
  const to = next.cells[move.program][move.passTo];
  if (from.passes <= 0) return { ok: false, reason: "no_pass" };
  if (to.size - to.passes <= 0) return { ok: false, reason: "no_failure" };
  from.passes -= 1;
  to.passes += 1;
  return { ok: true, state: next };
}

function checkGoal(state: State, goal: Goal): GoalCheck {
  const perLevel: Record<string, boolean> = {};
  let all = true;
  for (const level of state.levels) {
    const cellA = state.cells.A[level.id];
    const cellB = state.cells.B[level.id];
    const a = { n: cellA.passes, d: cellA.size };
    const b = { n: cellB.passes, d: cellB.size };
    const winner = goal.winsEveryLevel === "A" ? cmpRate(a, b) : cmpRate(b, a);
    const holds = winner > 0;
    perLevel[level.id] = holds;
    if (!holds) all = false;
  }
  const overallA: Fraction = { n: 0, d: 0 };
  const overallB: Fraction = { n: 0, d: 0 };
  for (const level of state.levels) {
    overallA.n += state.cells.A[level.id].passes;
    overallA.d += state.cells.A[level.id].size;
    overallB.n += state.cells.B[level.id].passes;
    overallB.d += state.cells.B[level.id].size;
  }
  const overallCmp =
    goal.winsOverall === "A" ? cmpRate(overallA, overallB) : cmpRate(overallB, overallA);
  const overallHolds = overallCmp > 0;
  return { met: all && overallHolds, perLevel, overallHolds };
}

const LIMITATION_OPTIONS: readonly [string, string, string, string] = [
  "Observed results cannot establish a benefit for an individual.",
  "Different group sizes change the weights in the pooled result.",
  "Splitting after assignment can compromise the fair comparison.",
  "The recorded totals answer this descriptive question directly.",
];

function renderOptions(kase: Case): RenderedOptions {
  const metric = kase.commit.metric;
  return {
    headlineOptions: [
      `A had the higher ${metric} when combined.`,
      `B had the higher ${metric} when combined.`,
      `A had the higher ${metric} in each group.`,
      `B had the higher ${metric} in each group.`,
    ],
    evidenceOptions: [
      LIMITATION_OPTIONS[0],
      LIMITATION_OPTIONS[1],
      LIMITATION_OPTIONS[2],
      LIMITATION_OPTIONS[3],
    ],
  };
}

function awardStars(puzzle: GamePuzzle, results: readonly StoryResult[]): StarAward {
  const complete =
    results.length === puzzle.case_ids.length &&
    puzzle.case_ids.every((id, i) => results[i]?.case_id === id);
  if (!complete) {
    return { right_call: false, on_your_own: false, looked_first: false };
  }
  const rightCall = results.every((r) => r.first_score !== null && r.first_score >= 3);
  const onYourOwn = results.every((r) => r.hints === 0);
  const isBuild = puzzle.min_swaps !== undefined;
  const lookedFirst = results.every((r) => {
    if (isBuild) {
      return (
        r.goal_reached !== false &&
        r.moves_to_goal !== null &&
        r.moves_to_goal !== undefined &&
        r.moves_to_goal <= 2 * (puzzle.min_swaps as number)
      );
    }
    return r.opened_breakdown === true;
  });
  return { right_call: rightCall, on_your_own: onYourOwn, looked_first: lookedFirst };
}

function unlockedLevels(manifest: GameManifest, completions: CompletionSet): string[] {
  const unlocked: string[] = [];
  if (!manifest.levels.length) return unlocked;
  if (completions.content_version !== manifest.content_version) {
    unlocked.push(manifest.levels[0].level_id);
    return unlocked;
  }
  const done = new Set(completions.puzzle_ids);
  for (let i = 0; i < manifest.levels.length; i += 1) {
    const level = manifest.levels[i];
    if (i === 0) {
      unlocked.push(level.level_id);
      continue;
    }
    const prev = manifest.levels[i - 1];
    if (prev.puzzles.every((p) => done.has(p.puzzle_id))) {
      unlocked.push(level.level_id);
    } else {
      break;
    }
  }
  return unlocked;
}

function scoreCommit(commit: Commit, answerKey: AnswerKey): CommitScore {
  const comparison: 0 | 1 = commit.comparison === answerKey.comparison ? 1 : 0;
  const a = new Set(commit.numbers);
  const b = new Set(answerKey.numbers);
  const numbers: 0 | 1 =
    a.size === 2 && b.size === 2 && [...b].every((x) => a.has(x)) ? 1 : 0;
  const headline: 0 | 1 = commit.headline === answerKey.headline ? 1 : 0;
  const limitation: 0 | 1 = commit.limitation === answerKey.limitation ? 1 : 0;
  return {
    comparison,
    numbers,
    headline,
    limitation,
    total: comparison + numbers + headline + limitation,
  };
}

const HINTS: readonly Hint[] = [
  {
    id: "hint-1",
    text: "Look at the group sizes. Which program has far more people in the highest-performing group?",
  },
  {
    id: "hint-2",
    text: "In the original table, the top group succeeds more often than the lower groups. What happens to a program's combined rate when most of its cases sit in that top group?",
  },
  {
    id: "hint-3",
    text: "Inside one program, totals stay locked. What happens to each group's rate when a pass and a fail trade places across groups?",
  },
];

function selectHint(_state: State, history: readonly string[]): Hint | null {
  const seen = new Set(history);
  return HINTS.find((h) => !seen.has(h.id)) ?? null;
}

function replay(kase: Case, condition: Condition, events: readonly EngineEvent[]): ReplayResult {
  const start = initialState(kase);
  const fixed = kase.kind === "build" ? null : start;
  let initial: State;
  if (kase.kind === "build" && condition === "worked_example" && kase.controlEnd) {
    initial = { ...cloneState(start), cells: cloneCells(kase.controlEnd) };
  } else {
    initial = cloneState(start);
  }
  let state = fixed ? cloneState(start) : cloneState(initial);
  const undo: State[] = [];
  const redo: State[] = [];
  const ordered = [...events].sort((x, y) => x.seq - y.seq);
  for (const event of ordered) {
    if (kase.kind !== "build") break;
    if (event.type === "move" && event.move) {
      const res = applyMove(state, event.move);
      if (res.ok) {
        undo.push(cloneState(state));
        redo.length = 0;
        state = res.state;
      }
    } else if (event.type === "undo") {
      const prev = undo.pop();
      if (prev) {
        redo.push(cloneState(state));
        state = prev;
      }
    } else if (event.type === "redo") {
      const next = redo.pop();
      if (next) {
        undo.push(cloneState(state));
        state = next;
      }
    } else if (event.type === "reset") {
      state = cloneState(initial);
      undo.length = 0;
      redo.length = 0;
    }
  }
  return { state, undo, redo };
}

function metrics(events: readonly EngineEvent[]): CaseMetrics {
  const ordered = [...events].sort((x, y) => x.seq - y.seq);
  let moves = 0;
  let rejected_moves = 0;
  let resets = 0;
  let hints = 0;
  let firstOpenTs: number | null = null;
  let commitTs: number | null = null;
  let commitSeq: number | null = null;
  let firstGoal: EngineEvent | null = null;
  let opened_breakdown = false;
  for (const e of ordered) {
    if (e.type === "case_open" && firstOpenTs === null) firstOpenTs = e.ts;
    if (e.type === "move") moves += 1;
    if (e.type === "move_rejected") rejected_moves += 1;
    if (e.type === "reset") resets += 1;
    if (e.type === "hint_shown") hints += 1;
    if (e.type === "breakdown_open" && commitSeq === null) opened_breakdown = true;
    if (e.type === "commit_submit") {
      if (commitTs === null) {
        commitTs = e.ts;
        commitSeq = e.seq;
        // Only a breakdown_open before commit_submit counts.
        opened_breakdown = ordered.some(
          (x) => x.type === "breakdown_open" && x.seq < (commitSeq as number),
        );
      }
    }
    if (e.goalMet && firstGoal === null) firstGoal = e;
  }
  const seconds_on_case =
    firstOpenTs !== null && commitTs !== null ? (commitTs - firstOpenTs) / 1000 : null;
  let moves_to_goal: number | null = null;
  let seconds_to_goal: number | null = null;
  if (firstGoal !== null) {
    moves_to_goal = ordered.filter((x) => x.type === "move" && x.seq <= firstGoal.seq).length;
    if (firstOpenTs !== null) {
      seconds_to_goal = (firstGoal.ts - firstOpenTs) / 1000;
    }
  }
  return {
    moves,
    rejected_moves,
    resets,
    hints,
    seconds_on_case,
    moves_to_goal,
    seconds_to_goal,
    opened_breakdown: commitSeq !== null ? opened_breakdown : false,
  };
}

export const fallbackEngine: EngineApi = {
  initialState,
  rates,
  applyMove,
  checkGoal,
  renderOptions,
  awardStars,
  unlockedLevels,
  scoreCommit,
  selectHint,
  replay,
  metrics,
};

export { HINTS as FALLBACK_HINTS };
