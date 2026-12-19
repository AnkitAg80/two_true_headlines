/** Local-time deadline text with whole minutes left. Pure so it can be tested with a fixed clock. */
export function deadlineText(iso: string, nowMs: number): string {
  const end = Date.parse(iso);
  if (!Number.isFinite(end)) return "";
  const left = end - nowMs;
  if (left <= 0) return "Main practice time is up.";
  const minutes = Math.max(1, Math.ceil(left / 60_000));
  const clock = new Date(end).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return `About ${minutes} ${minutes === 1 ? "minute" : "minutes"} left (ends ${clock}). Reopening does not add time.`;
}

export function stepLabel(phase: "pre" | "practice" | "post" | "delayed", index: number, count: number): string {
  if (phase === "practice") return index <= 1 ? "Main practice" : `Follow-up story, ${index - 1} of ${count - 1}`;
  const name = phase === "pre" ? "Pre-test" : phase === "post" ? "Post-test" : "Delayed form";
  return `${name}, ${index} of ${count}`;
}

export const PHASE_COUNT = { pre: 3, practice: 4, post: 3, delayed: 3 } as const;
