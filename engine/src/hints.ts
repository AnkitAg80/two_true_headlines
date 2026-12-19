import type { Hint, HintSettings, State } from "./types";
import { assertValidState } from "./validation";

/**
 * Reviewed Socratic hints from content.md §7. No worked move, target count
 * or implied direction. Game Levels 2-3 only; the server controls phase and
 * availability. Pilot arms and the final puzzle never call this with hints
 * enabled.
 */
export const HINTS: readonly Hint[] = [
  {
    id: "hint-1",
    text: "Look at the group sizes. Which program has far more people in the highest-performing group?",
  },
  {
    id: "hint-2",
    text: "In the original table, the top group succeeds more often than the groups beneath it. What happens to a program's combined rate when most of its cases sit in that top group?",
  },
  {
    id: "hint-3",
    text: "Inside one program, totals stay locked. What happens to each group's rate when a pass and a fail trade places across groups?",
  },
];

const HINT_IDS = new Set(HINTS.map((hint) => hint.id));

export function isReviewedHintId(value: string): boolean {
  return HINT_IDS.has(value);
}

/**
 * Return the next reviewed hint ID not already shown, or null when the
 * ladder is exhausted or hints are disabled. `history` is the list of hint
 * IDs already shown for the case.
 */
export function selectHint(
  state: State,
  history: readonly string[],
  settings: HintSettings = { enabled: true },
): string | null {
  assertValidState(state);
  if (!settings.enabled) return null;

  const shown = new Set(history.filter((id) => isReviewedHintId(id)));
  for (const hint of HINTS) {
    if (!shown.has(hint.id)) return hint.id;
  }
  return null;
}
