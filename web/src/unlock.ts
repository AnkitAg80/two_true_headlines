import type { Stars } from "./types";

export type PuzzleDef = {
  puzzle_id: string;
  title: string;
  level_id: string;
  level_name: string;
  case_ids: readonly string[];
};

export const PUZZLES: readonly PuzzleDef[] = [
  { puzzle_id: "L1-1", title: "Hospitals", level_id: "1", level_name: "Spot it", case_ids: ["t1-hospitals"] },
  { puzzle_id: "L1-2", title: "Buses", level_id: "1", level_name: "Spot it", case_ids: ["l1-2-buses"] },
  { puzzle_id: "L1-3", title: "Shelters", level_id: "1", level_name: "Spot it", case_ids: ["l1-3-shelters"] },
  { puzzle_id: "L2-1", title: "Coaching centres", level_id: "2", level_name: "Build it", case_ids: ["main-coaching"] },
  { puzzle_id: "L2-2", title: "Clinics", level_id: "2", level_name: "Build it", case_ids: ["l2-2-clinics"] },
  { puzzle_id: "L2-3", title: "Bootcamps", level_id: "2", level_name: "Build it", case_ids: ["l2-3-bootcamps"] },
  { puzzle_id: "L3-1", title: "Schools", level_id: "3", level_name: "Build it harder", case_ids: ["l3-1-schools"] },
  { puzzle_id: "L3-2", title: "Tutors", level_id: "3", level_name: "Build it harder", case_ids: ["l3-2-tutors"] },
  { puzzle_id: "L3-3", title: "City hospitals", level_id: "3", level_name: "Build it harder", case_ids: ["l3-3-hospitals"] },
  { puzzle_id: "L4-1", title: "Free throws", level_id: "4", level_name: "Don't split", case_ids: ["t2-freethrows"] },
  { puzzle_id: "L4-2", title: "Tutoring trial", level_id: "4", level_name: "Don't split", case_ids: ["t3-tutoring"] },
  { puzzle_id: "L4-3", title: "Districts", level_id: "4", level_name: "Don't split", case_ids: ["l4-3-districts"] },
  {
    puzzle_id: "L5",
    title: "Front page",
    level_id: "5",
    level_name: "Front page",
    case_ids: ["l5-1-batteries", "l5-2-libraries", "l5-3-reminders"],
  },
];

export const LEVEL_ORDER = ["1", "2", "3", "4", "5"] as const;

const KNOWN = new Set(PUZZLES.map((puzzle) => puzzle.puzzle_id));

export function puzzleById(id: string): PuzzleDef | null {
  return PUZZLES.find((puzzle) => puzzle.puzzle_id === id) ?? null;
}

export function levelComplete(levelId: string, completed: ReadonlySet<string>): boolean {
  const inLevel = PUZZLES.filter((puzzle) => puzzle.level_id === levelId);
  return inLevel.length > 0 && inLevel.every((puzzle) => completed.has(puzzle.puzzle_id));
}

/** Completion alone. Stars never gate a level. Level 1 starts open. */
export function isPuzzleUnlocked(puzzleId: string, completed: ReadonlySet<string>): boolean {
  const puzzle = puzzleById(puzzleId);
  if (!puzzle) return false;
  const index = LEVEL_ORDER.indexOf(puzzle.level_id as (typeof LEVEL_ORDER)[number]);
  if (index <= 0) return true;
  for (let i = 0; i < index; i += 1) {
    const levelId = LEVEL_ORDER[i];
    if (!levelId || !levelComplete(levelId, completed)) return false;
  }
  return true;
}

export type DemoAward = Stars;

export type DemoProgress = Record<string, DemoAward>;

export function emptyStars(): Stars {
  return { right_call: false, on_your_own: false, looked_first: false };
}

export function isStars(value: unknown): value is Stars {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.right_call === "boolean"
    && typeof row.on_your_own === "boolean"
    && typeof row.looked_first === "boolean"
    && Object.keys(row).length === 3;
}

/**
 * Ignore corrupt, obsolete, or prerequisite-breaking demo records.
 * A later puzzle without its earlier levels is dropped, and so is anything after the break.
 */
export function parseDemoProgress(raw: string | null): { progress: DemoProgress; warning: string | null } {
  if (raw === null || raw.trim() === "") return { progress: {}, warning: null };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { progress: {}, warning: "Saved demo progress could not be read. Starting fresh on this browser." };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { progress: {}, warning: "Saved demo progress was the wrong shape. Starting fresh on this browser." };
  }
  const progress: DemoProgress = {};
  for (const [id, award] of Object.entries(parsed as Record<string, unknown>)) {
    if (!KNOWN.has(id) || !isStars(award)) {
      return { progress: {}, warning: "Saved demo progress had an unknown puzzle or a bad star record. Starting fresh on this browser." };
    }
    progress[id] = award;
  }
  const completed = new Set(Object.keys(progress));
  for (const id of completed) {
    if (!isPuzzleUnlocked(id, new Set([...completed].filter((other) => other !== id)))) {
      return {
        progress: {},
        warning: "Saved demo progress skipped a level. Starting fresh on this browser.",
      };
    }
  }
  return { progress, warning: null };
}

export function starLines(stars: Stars): string[] {
  return [
    stars.right_call ? "Right call: earned" : "Right call: not earned",
    stars.on_your_own ? "On your own: earned" : "On your own: not earned",
    stars.looked_first ? "Looked first: earned" : "Looked first: not earned",
  ];
}

export function starCount(stars: Stars): number {
  return Number(stars.right_call) + Number(stars.on_your_own) + Number(stars.looked_first);
}

export type PersistPolicy = "none" | "local" | "server";

export function mergeDemoProgress(progress: DemoProgress, puzzleId: string, stars: Stars): DemoProgress {
  if (progress[puzzleId]) return progress;
  if (!isPuzzleUnlocked(puzzleId, new Set(Object.keys(progress)))) return progress;
  return { ...progress, [puzzleId]: stars };
}

export function overlayClientMap<T extends { puzzle_id: string; locked: boolean | null; complete: boolean | null; stars: Stars | null }>(
  puzzles: readonly T[],
  progress: DemoProgress,
): T[] {
  const completed = new Set(Object.keys(progress));
  return puzzles.map((puzzle) => ({
    ...puzzle,
    locked: !isPuzzleUnlocked(puzzle.puzzle_id, completed),
    complete: completed.has(puzzle.puzzle_id),
    stars: progress[puzzle.puzzle_id] ?? null,
  }));
}

export function persistPolicy(mode: "coded" | "demo" | "judge_demo" | "study"): PersistPolicy {
  if (mode === "demo") return "local";
  if (mode === "coded") return "server";
  return "none";
}
