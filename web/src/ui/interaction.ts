import { flushSync } from "react-dom";
import type { Cells, MoveAction } from "../types";

export function previewMove(cells: Cells, move: MoveAction): Cells {
  const column = cells[move.program];
  const from = column[move.passFrom];
  const to = column[move.passTo];
  if (!from || !to || from === to || !from.passes || to.passes >= to.size) return cells;
  return { ...cells, [move.program]: {
    ...column,
    [move.passFrom]: { ...from, passes: from.passes - 1 },
    [move.passTo]: { ...to, passes: to.passes + 1 },
  } };
}

export function changePage(update: () => void) {
  if (typeof document === "undefined" || !document.startViewTransition ||
      matchMedia("(prefers-reduced-motion: reduce)").matches) {
    update();
    return;
  }
  return document.startViewTransition(() => flushSync(update)).updateCallbackDone;
}

export function buttonFeedback() {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function press(event: PointerEvent) {
    const button = (event.target as Element).closest("button:enabled");
    if (!button || reduced.matches) return;
    const rect = button.getBoundingClientRect();
    const ink = document.createElement("i");
    ink.className = "ink-ring";
    ink.style.left = event.clientX - rect.left + "px";
    ink.style.top = event.clientY - rect.top + "px";
    button.append(ink);
    setTimeout(() => ink.remove(), 480);
  }
  function pull(event: PointerEvent) {
    if (event.pointerType !== "mouse" || reduced.matches) return;
    const button = (event.target as Element).closest<HTMLButtonElement>("button.primary,button[type=submit]");
    if (!button) return;
    const box = button.getBoundingClientRect();
    button.style.translate = `${(event.clientX - box.left - box.width / 2) * .055}px ${(event.clientY - box.top - box.height / 2) * .12}px`;
    button.onpointerleave = () => { button.style.translate = ""; };
  }
  document.addEventListener("pointerdown", press);
  document.addEventListener("pointermove", pull);
  return () => {
    document.removeEventListener("pointerdown", press);
    document.removeEventListener("pointermove", pull);
  };
}
