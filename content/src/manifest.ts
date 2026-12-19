import type { Manifest } from "./types.js";

export const MANIFEST: Manifest = {
  content_version: "0.4.2",
  protocol_version: "1",
  study_close_at: "2026-12-27T23:45:00.000Z",
  forms: {
    A: ["a1-airlines", "a2-couriers", "a3-trains"],
    B: ["b1-treatments", "b2-courses", "b3-studios"],
    D: ["d1-colleges", "d2-assembly", "d3-studyapp"],
  },
  main_case_id: "main-coaching",
  transfer_ids: ["t1-hospitals", "t2-freethrows", "t3-tutoring"],
  practice_ids: ["main-coaching", "t1-hospitals", "t2-freethrows", "t3-tutoring"],
  build_hints: [
    "Look at the group sizes. Which program has far more people in the highest-performing group?",
    "In the original table, the top group succeeds more often than the lower groups. What happens to a program's combined rate when most of its cases sit in that top group?",
    "Inside one program, totals stay locked. What happens to each group's rate when a pass and a fail trade places across groups?",
  ],
  game: {
    levels: [
      {
        level_id: "L1",
        name: "Spot it",
        puzzles: [
          { puzzle_id: "L1-1", case_ids: ["t1-hospitals"], hints: false },
          { puzzle_id: "L1-2", case_ids: ["l1-2-buses"], hints: false },
          { puzzle_id: "L1-3", case_ids: ["l1-3-shelters"], hints: false },
        ],
      },
      {
        level_id: "L2",
        name: "Build it",
        puzzles: [
          { puzzle_id: "L2-1", case_ids: ["main-coaching"], hints: true },
          { puzzle_id: "L2-2", case_ids: ["l2-2-clinics"], hints: true },
          { puzzle_id: "L2-3", case_ids: ["l2-3-bootcamps"], hints: true },
        ],
      },
      {
        level_id: "L3",
        name: "Build it harder",
        puzzles: [
          { puzzle_id: "L3-1", case_ids: ["l3-1-schools"], hints: true },
          { puzzle_id: "L3-2", case_ids: ["l3-2-tutors"], hints: true },
          { puzzle_id: "L3-3", case_ids: ["l3-3-hospitals"], hints: true },
        ],
      },
      {
        level_id: "L4",
        name: "Don't split",
        puzzles: [
          { puzzle_id: "L4-1", case_ids: ["t2-freethrows"], hints: false },
          { puzzle_id: "L4-2", case_ids: ["t3-tutoring"], hints: false },
          { puzzle_id: "L4-3", case_ids: ["l4-3-districts"], hints: false },
        ],
      },
      {
        level_id: "L5",
        name: "Front page",
        puzzles: [{ puzzle_id: "L5", case_ids: ["l5-1-batteries", "l5-2-libraries", "l5-3-reminders"], hints: false }],
      },
    ],
  },
};
