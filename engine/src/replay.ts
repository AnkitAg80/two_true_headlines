import { applyMove, cloneCells, cloneLevels, cloneState } from "./state";
import {
  PROGRAMS,
  type Case,
  type Cells,
  type Condition,
  type EngineEvent,
  type ReplayResult,
  type State,
} from "./types";
import { assertValidCase, EngineError } from "./validation";

function baseCells(caseValue: Case, condition: Condition): Cells {
  if (caseValue.kind === "build") {
    if (condition === "worked_example" && caseValue.controlEnd) {
      return caseValue.controlEnd;
    }
    return caseValue.start;
  }
  return caseValue.table;
}

/**
 * Fold accepted actions in sequence.
 *
 * - Editor builds start at `start`; legal swaps apply, undo/redo restore
 *   exact states and a new move clears redo. Reset restores the immutable
 *   start and clears both stacks.
 * - The worked main commit uses `controlEnd` as the scored cells.
 * - Fixed cases use `table` in both conditions.
 * - Move, undo, redo and reset are unavailable outside the editor. Rejected
 *   attempts never change state.
 */
export function replay(
  caseValue: Case,
  condition: Condition,
  events: readonly EngineEvent[],
): ReplayResult {
  assertValidCase(caseValue);
  if (condition !== "editor" && condition !== "worked_example") {
    throw new EngineError("invalid_condition", "condition must be editor or worked_example");
  }
  if (!Array.isArray(events)) {
    throw new EngineError("invalid_events", "events must be an ordered array");
  }

  const base: State = {
    programs: [...PROGRAMS],
    levels: cloneLevels(caseValue.levels),
    cells: cloneCells(baseCells(caseValue, condition)),
  };

  const ordered = [...events].sort((left, right) => left.seq - right.seq);
  const editor = caseValue.kind === "build" && condition === "editor";
  let current = base;
  const undo: Cells[] = [];
  const redo: Cells[] = [];

  for (const event of ordered) {
    switch (event.type) {
      case "move": {
        if (!editor || !event.move) break;
        const result = applyMove(current, event.move);
        if (result.ok) {
          undo.push(cloneCells(current.cells));
          redo.length = 0;
          current = result.state;
        }
        break;
      }
      case "undo": {
        if (!editor) break;
        const previous = undo.pop();
        if (previous) {
          redo.push(cloneCells(current.cells));
          current = { ...current, cells: cloneCells(previous) };
        }
        break;
      }
      case "redo": {
        if (!editor) break;
        const next = redo.pop();
        if (next) {
          undo.push(cloneCells(current.cells));
          current = { ...current, cells: cloneCells(next) };
        }
        break;
      }
      case "reset": {
        if (!editor) break;
        undo.length = 0;
        redo.length = 0;
        current = cloneState(base);
        break;
      }
      default:
        break;
    }
  }

  return { state: current, undo, redo };
}
