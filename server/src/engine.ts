import {
  applyMove,
  awardStars,
  checkGoal,
  HINTS,
  initialState,
  metrics,
  rates,
  renderOptions,
  replay as engineReplay,
  scoreCommit,
  selectHint as engineSelectHint,
  unlockedLevels,
  type Case as EngineCase,
  type Cells,
  type EngineEvent as RealEngineEvent,
  type GameManifest,
  type GamePuzzle,
  type State as EngineState,
} from "@tth/engine";
import type {
  Case,
  CompletionSet,
  Condition,
  EngineApi,
  EngineEvent,
  Hint,
  ReplayResult,
  State,
} from "./types.js";

function cellsToState(base: EngineState, cells: Cells): State {
  return {
    programs: [...base.programs],
    levels: base.levels.map((l) => ({ ...l })),
    cells: structuredClone(cells),
  };
}

/**
 * Single engine port used by every server module, backed directly by the
 * real @tth/engine workspace package.
 */
export const engine: EngineApi = {
  initialState(kase: Case): State {
    return initialState(kase as EngineCase);
  },

  rates(state: State) {
    return rates(state as EngineState);
  },

  applyMove(state: State, move) {
    return applyMove(state as EngineState, move);
  },

  checkGoal(state: State, goal) {
    return checkGoal(state as EngineState, goal);
  },

  renderOptions(kase: Case) {
    return renderOptions(kase as EngineCase);
  },

  awardStars(puzzle: GamePuzzle, results) {
    return awardStars(puzzle, results);
  },

  unlockedLevels(manifest: GameManifest, completions: CompletionSet) {
    return unlockedLevels(manifest, completions);
  },

  scoreCommit(commit, answerKey) {
    return scoreCommit(commit, answerKey);
  },

  selectHint(state: State, history: readonly string[]): Hint | null {
    const id = engineSelectHint(state as EngineState, history, { enabled: true });
    if (!id) return null;
    const found = HINTS.find((h) => h.id === id);
    return found ? { id: found.id, text: found.text } : null;
  },

  replay(kase: Case, condition: Condition, events: readonly EngineEvent[]): ReplayResult {
    const real = engineReplay(kase as EngineCase, condition, events as readonly RealEngineEvent[]);
    return {
      state: real.state,
      undo: real.undo.map((c) => cellsToState(real.state, c)),
      redo: real.redo.map((c) => cellsToState(real.state, c)),
    };
  },

  metrics(events: readonly EngineEvent[]) {
    return metrics(events as readonly RealEngineEvent[]);
  },
};
