import type { GamePuzzle, StarAward, StoryResult } from "./types";
import { EngineError, isPlainObject } from "./validation";

function fail(code: string, message: string): never {
  throw new EngineError(code, message);
}

export function assertValidPuzzle(puzzle: GamePuzzle): void {
  if (!isPlainObject(puzzle)) fail("invalid_puzzle", "puzzle must be an object");
  if (typeof puzzle.puzzle_id !== "string" || puzzle.puzzle_id.trim().length === 0) {
    fail("invalid_puzzle", "puzzle_id must be a non-empty string");
  }
  if (!Array.isArray(puzzle.case_ids) || puzzle.case_ids.length === 0) {
    fail("invalid_puzzle", "puzzle must contain at least one case id");
  }
  const seen = new Set<string>();
  for (const id of puzzle.case_ids) {
    if (typeof id !== "string" || id.trim().length === 0) {
      fail("invalid_puzzle", "case ids must be non-empty strings");
    }
    if (seen.has(id)) fail("invalid_puzzle", `duplicate case id in puzzle: ${id}`);
    seen.add(id);
  }
  if (puzzle.hint_policy !== "enabled" && puzzle.hint_policy !== "disabled") {
    fail("invalid_puzzle", "hint_policy must be enabled or disabled");
  }
  if (puzzle.min_swaps !== undefined) {
    if (!Number.isSafeInteger(puzzle.min_swaps) || puzzle.min_swaps <= 0) {
      fail("invalid_puzzle", "min_swaps must be a positive safe integer when present");
    }
  }
}

function assertValidStoryResult(result: StoryResult): void {
  if (!isPlainObject(result)) fail("invalid_result", "story result must be an object");
  if (typeof result.case_id !== "string" || result.case_id.length === 0) {
    fail("invalid_result", "case_id must be a non-empty string");
  }
  if (result.first_score !== null) {
    if (
      typeof result.first_score !== "number" ||
      !Number.isInteger(result.first_score) ||
      result.first_score < 0 ||
      result.first_score > 4
    ) {
      fail("invalid_result", "first_score must be null or an integer from 0 through 4");
    }
  }
  if (
    typeof result.hints !== "number" ||
    !Number.isSafeInteger(result.hints) ||
    result.hints < 0
  ) {
    fail("invalid_result", "hints must be a non-negative safe integer");
  }
  if (typeof result.opened_breakdown !== "boolean") {
    fail("invalid_result", "opened_breakdown must be a boolean");
  }
  if (result.moves_to_goal !== undefined && result.moves_to_goal !== null) {
    if (
      typeof result.moves_to_goal !== "number" ||
      !Number.isSafeInteger(result.moves_to_goal) ||
      result.moves_to_goal < 0
    ) {
      fail("invalid_result", "moves_to_goal must be null or a non-negative safe integer");
    }
  }
  if (result.goal_reached !== undefined && typeof result.goal_reached !== "boolean") {
    fail("invalid_result", "goal_reached must be a boolean when present");
  }
}

const ZERO_AWARD: StarAward = { right_call: false, on_your_own: false, looked_first: false };

/**
 * First-completion star award from levels.md §5. The caller stores the
 * award once per puzzle on first completion and never overwrites it on
 * replay. No clock enters the calculation.
 *
 * - Right call: at least 3/4 on the first accepted commit.
 * - On your own: zero hints shown.
 * - Looked first: read puzzles opened the breakdown before submission;
 *   builds used at most twice the verified minimum accepted swaps through
 *   the first goal, including swaps later undone.
 * - Final puzzle: every criterion is conjunctive across all three stories.
 *
 * Incomplete result sets or unfinished stories earn zero stars.
 */
export function awardStars(puzzle: GamePuzzle, results: readonly StoryResult[]): StarAward {
  assertValidPuzzle(puzzle);
  if (!Array.isArray(results)) fail("invalid_result", "results must be an array");

  const byCase = new Map<string, StoryResult>();
  for (const result of results) {
    assertValidStoryResult(result);
    if (byCase.has(result.case_id)) return { ...ZERO_AWARD };
    byCase.set(result.case_id, result);
  }

  if (byCase.size !== puzzle.case_ids.length) return { ...ZERO_AWARD };

  const ordered: StoryResult[] = [];
  for (const caseId of puzzle.case_ids) {
    const result = byCase.get(caseId);
    if (!result) return { ...ZERO_AWARD };
    ordered.push(result);
  }

  // Unfinished attempts earn nothing.
  if (ordered.some((result) => result.first_score === null)) return { ...ZERO_AWARD };

  const isBuild = puzzle.min_swaps !== undefined;

  const right_call = ordered.every((result) => (result.first_score as number) >= 3);
  const on_your_own = ordered.every((result) => result.hints === 0);
  const looked_first = isBuild
    ? ordered.every(
        (result) =>
          result.goal_reached === true &&
          result.moves_to_goal !== undefined &&
          result.moves_to_goal !== null &&
          result.moves_to_goal <= 2 * (puzzle.min_swaps as number),
      )
    : ordered.every((result) => result.opened_breakdown);

  return { right_call, on_your_own, looked_first };
}
