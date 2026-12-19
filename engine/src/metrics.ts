import type { CaseMetrics, EngineEvent } from "./types";
import { EngineError } from "./validation";

function elapsedSeconds(start: number, end: number): number | null {
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  const milliseconds = end - start;
  if (milliseconds < 0) return null;
  return milliseconds / 1000;
}

/**
 * Event-log process metrics for one ordered case log. Timestamps are UTC
 * epoch milliseconds; returned durations are seconds. Internal `goalMet`
 * flags mark the first action that reached the goal (including history
 * navigation) without appending a separate event.
 */
export function metrics(events: readonly EngineEvent[]): CaseMetrics {
  if (!Array.isArray(events)) {
    throw new EngineError("invalid_events", "events must be an ordered array");
  }

  const ordered = [...events].sort((left, right) => left.seq - right.seq);

  let moves = 0;
  let rejectedMoves = 0;
  let resets = 0;
  let hints = 0;

  let firstOpen: EngineEvent | undefined;
  let commit: EngineEvent | undefined;
  let firstGoal: EngineEvent | undefined;

  for (const event of ordered) {
    if (event.type === "case_open" && !firstOpen) firstOpen = event;
    if (event.type === "commit_submit" && !commit) commit = event;
    if (event.goalMet === true && !firstGoal) firstGoal = event;

    if (event.type === "move") moves += 1;
    if (event.type === "move_rejected") rejectedMoves += 1;
    if (event.type === "reset") resets += 1;
    if (event.type === "hint_shown") hints += 1;
  }

  let movesToGoal: number | null = null;
  if (firstGoal) {
    let acceptedSoFar = 0;
    for (const event of ordered) {
      if (event.type === "move") acceptedSoFar += 1;
      if (event === firstGoal) {
        movesToGoal = acceptedSoFar;
        break;
      }
    }
  }

  const secondsOnCase = firstOpen && commit ? elapsedSeconds(firstOpen.ts, commit.ts) : null;
  const secondsToGoal =
    firstOpen && firstGoal ? elapsedSeconds(firstOpen.ts, firstGoal.ts) : null;

  let openedBreakdown = false;
  if (commit) {
    for (const event of ordered) {
      if (event === commit) break;
      if (event.type === "breakdown_open") {
        openedBreakdown = true;
        break;
      }
    }
  }

  return {
    moves,
    rejected_moves: rejectedMoves,
    resets,
    hints,
    seconds_on_case: secondsOnCase,
    moves_to_goal: movesToGoal,
    seconds_to_goal: secondsToGoal,
    opened_breakdown: openedBreakdown,
  };
}
