import type { ProgramId } from "./types";

export type SeatKind = "pass" | "fail";

export type Seat = {
  program: ProgramId;
  levelId: string;
  kind: SeatKind;
};

export type Selection =
  | { kind: "idle" }
  | { kind: "pass"; program: ProgramId; levelId: string };

export type SelectionResult = {
  selection: Selection;
  move: { program: ProgramId; passFrom: string; passTo: string } | null;
  error: string | null;
};

export function selectSeat(selection: Selection, seat: Seat): SelectionResult {
  if (seat.kind === "pass") {
    return {
      selection: { kind: "pass", program: seat.program, levelId: seat.levelId },
      move: null,
      error: null,
    };
  }
  if (selection.kind !== "pass") {
    return {
      selection,
      move: null,
      error: "Select a pass first, then a failure in another group of the same program.",
    };
  }
  if (selection.program !== seat.program) {
    return {
      selection,
      move: null,
      error: "Stay inside the same program. A pass and a failure have to belong to one column.",
    };
  }
  if (selection.levelId === seat.levelId) {
    return {
      selection,
      move: null,
      error: "Choose a failure in a different group. Totals inside a group cannot create a new pass.",
    };
  }
  return {
    selection: { kind: "idle" },
    move: { program: seat.program, passFrom: selection.levelId, passTo: seat.levelId },
    error: null,
  };
}

export function selectionOnKey(key: string): "activate" | "clear" | null {
  if (key === "Enter" || key === " ") return "activate";
  if (key === "Escape") return "clear";
  return null;
}
