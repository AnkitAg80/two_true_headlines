import type {
  BuildCase,
  Cells,
  FixedCase,
  GameLevel,
  GameManifest,
  GamePuzzle,
  Level,
} from "../src/index";

export const MAIN_LEVELS: readonly Level[] = [
  { id: "adv", label: "Strong at entry" },
  { id: "fnd", label: "Weak at entry" },
];

export const MAIN_START: Cells = {
  A: { adv: { size: 10, passes: 7 }, fnd: { size: 40, passes: 26 } },
  B: { adv: { size: 40, passes: 30 }, fnd: { size: 10, passes: 7 } },
};

export const MAIN_CONTROL_END: Cells = {
  A: { adv: { size: 10, passes: 9 }, fnd: { size: 40, passes: 24 } },
  B: { adv: { size: 40, passes: 32 }, fnd: { size: 10, passes: 5 } },
};

export const mainCase: BuildCase = {
  id: "main-coaching",
  kind: "build",
  hypothetical: true,
  story: {
    outlet: "The Westfield Courier",
    draftHeadline: "Centre B beats Centre A on total pass rate: 74% vs 66%.",
    context:
      "Build a hypothetical town with locked totals and class sizes where Centre B (B) leads overall while Centre A (A) leads across all entry tiers.",
  },
  programs: { A: "Centre A", B: "Centre B" },
  levels: MAIN_LEVELS,
  commit: {
    question: "Check the table: which coaching centre led on pass rate across all entry tiers? Cite the weak-at-entry row.",
    metric: "pass rate",
    metric_kind: "rate",
    scope: "by_level",
    focal_row: "fnd",
    limitation_rationale: "individual_observational",
    claimToEvaluate:
      "Claim to check: 'Because one centre leads across all entry tiers, moving any single student there will raise their exam odds.'",
  },
  answerKey: { comparison: "by_level", numbers: ["A.fnd", "B.fnd"], headline: 2, limitation: 0 },
  analysis: { is_reversal: true, misleading_headline_ids: [0, 1, 3] },
  start: MAIN_START,
  goal: { type: "reversal", winsEveryLevel: "A", winsOverall: "B" },
  solutions: [],
  min_swaps: 2,
  controlEnd: MAIN_CONTROL_END,
};

export const THREE_LEVELS: readonly Level[] = [
  { id: "strong", label: "Strong" },
  { id: "mid", label: "Middle" },
  { id: "weak", label: "Weak" },
];

export const THREE_START: Cells = {
  A: {
    strong: { size: 10, passes: 8 },
    mid: { size: 30, passes: 18 },
    weak: { size: 60, passes: 24 },
  },
  B: {
    strong: { size: 60, passes: 50 },
    mid: { size: 30, passes: 19 },
    weak: { size: 10, passes: 5 },
  },
};

export const threeGroupCase: BuildCase = {
  id: "l3-1-schools",
  kind: "build",
  hypothetical: true,
  story: {
    outlet: "County Schools Press",
    draftHeadline: "Meadowbrook High beats Crest High on total pass rate: 74% vs 50%.",
    context:
      "Build a hypothetical 3-tier school table with locked totals and band sizes where Meadowbrook High (B) leads overall while Crest High (A) leads across all entry bands.",
  },
  programs: { A: "Crest High", B: "Meadowbrook High" },
  levels: THREE_LEVELS,
  commit: {
    question: "Check the table: which school led on pass rate across all entry bands? Cite the middle-band row.",
    metric: "pass rate",
    metric_kind: "rate",
    scope: "by_level",
    focal_row: "mid",
    limitation_rationale: "individual_observational",
    claimToEvaluate:
      "Claim to check: 'Because one school leads across all entry bands, moving any single pupil there will boost their exam chance.'",
  },
  answerKey: { comparison: "by_level", numbers: ["A.mid", "B.mid"], headline: 2, limitation: 0 },
  analysis: { is_reversal: true, misleading_headline_ids: [0, 1, 3] },
  start: THREE_START,
  goal: { type: "reversal", winsEveryLevel: "A", winsOverall: "B" },
  solutions: [],
  min_swaps: 5,
};

export const FIXED_LEVELS: readonly Level[] = [
  { id: "mild", label: "Mild" },
  { id: "severe", label: "Severe" },
];

export const FIXED_TABLE: Cells = {
  A: { mild: { size: 200, passes: 190 }, severe: { size: 100, passes: 30 } },
  B: { mild: { size: 300, passes: 270 }, severe: { size: 20, passes: 5 } },
};

export const fixedReversalCase: FixedCase = {
  id: "t1-hospitals",
  kind: "transfer",
  hypothetical: true,
  story: {
    outlet: "County Health Watch",
    draftHeadline: "Hospital Y beats Hospital X on total survival: 85.9% vs 73.3%.",
    context:
      "Hypothetical quarterly survival counts comparing Hospital X (A) and Hospital Y (B), categorized by incoming patient severity.",
  },
  programs: { A: "Hospital X", B: "Hospital Y" },
  levels: FIXED_LEVELS,
  commit: {
    question:
      "Check the table: which hospital led on survival across all severity tiers? Cite the severity tier where the overall leader had more admissions.",
    metric: "survival rate",
    metric_kind: "rate",
    scope: "by_level",
    focal_row: "mild",
    limitation_rationale: "individual_observational",
    claimToEvaluate:
      "Claim to check: 'Whichever hospital leads across all severity tiers is guaranteed to raise survival odds of any single incoming patient.'",
  },
  answerKey: { comparison: "by_level", numbers: ["A.mild", "B.mild"], headline: 2, limitation: 0 },
  analysis: { is_reversal: true, misleading_headline_ids: [0, 1, 3] },
  table: FIXED_TABLE,
};

/** Count-question fixed case with A leading overall and in both groups. */
export const fixedCountCase: FixedCase = {
  id: "t2-freethrows",
  kind: "transfer",
  hypothetical: true,
  story: {
    outlet: "Varsity Sports Desk",
    draftHeadline: "Player P sank more free throws than Player Q over the season: 70 vs 60 made shots.",
    context:
      "Hypothetical season free-throw counts comparing Player P (A) and Player Q (B) across home and away arenas.",
  },
  programs: { A: "Player P", B: "Player Q" },
  levels: [
    { id: "home", label: "Home" },
    { id: "away", label: "Away" },
  ],
  commit: {
    question: "Check the table: which player led on total made free throws across all season shots? Cite the matching row.",
    metric: "made free-throw total",
    metric_kind: "count",
    scope: "overall",
    focal_row: null,
    limitation_rationale: "direct_descriptive",
    claimToEvaluate:
      "Claim to check: 'Even though the desk only wants to report who made more season free throws, the table counts alone cannot settle that tally.'",
  },
  answerKey: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 0, limitation: 3 },
  analysis: { is_overall_correct: true, misleading_headline_ids: [1, 2, 3] },
  table: {
    A: { home: { size: 50, passes: 40 }, away: { size: 50, passes: 30 } },
    B: { home: { size: 50, passes: 35 }, away: { size: 50, passes: 25 } },
  },
};

export function cellsFromMainPair(aAdv: number, bAdv: number): Cells {
  return {
    A: {
      adv: { size: 10, passes: aAdv },
      fnd: { size: 40, passes: 33 - aAdv },
    },
    B: {
      adv: { size: 40, passes: bAdv },
      fnd: { size: 10, passes: 37 - bAdv },
    },
  };
}

export function mainStateFromPair(aAdv: number, bAdv: number) {
  return {
    programs: ["A", "B"] as const,
    levels: MAIN_LEVELS,
    cells: cellsFromMainPair(aAdv, bAdv),
  };
}

export const buildPuzzle: GamePuzzle = {
  puzzle_id: "L2-1",
  case_ids: ["main-coaching"],
  hint_policy: "disabled",
  min_swaps: 2,
};

export const readPuzzle: GamePuzzle = {
  puzzle_id: "L1-1",
  case_ids: ["t1-hospitals"],
  hint_policy: "disabled",
};

export const finalPuzzle: GamePuzzle = {
  puzzle_id: "L5",
  case_ids: ["l5-1-batteries", "l5-2-libraries", "l5-3-reminders"],
  hint_policy: "disabled",
};

function readPuzzleWith(id: string, caseId: string): GamePuzzle {
  return { puzzle_id: id, case_ids: [caseId], hint_policy: "disabled" };
}

function buildPuzzleWith(id: string, caseId: string, minSwaps: number): GamePuzzle {
  return { puzzle_id: id, case_ids: [caseId], hint_policy: "enabled", min_swaps: minSwaps };
}

export const gameLevels: readonly GameLevel[] = [
  {
    level_id: "L1",
    name: "Spot it",
    puzzles: [
      readPuzzleWith("L1-1", "t1-hospitals"),
      readPuzzleWith("L1-2", "l1-2-buses"),
      readPuzzleWith("L1-3", "l1-3-shelters"),
    ],
  },
  {
    level_id: "L2",
    name: "Build it",
    puzzles: [
      buildPuzzleWith("L2-1", "main-coaching", 2),
      buildPuzzleWith("L2-2", "l2-2-clinics", 4),
      buildPuzzleWith("L2-3", "l2-3-bootcamps", 4),
    ],
  },
  {
    level_id: "L3",
    name: "Build it harder",
    puzzles: [
      buildPuzzleWith("L3-1", "l3-1-schools", 5),
      buildPuzzleWith("L3-2", "l3-2-tutors", 6),
      buildPuzzleWith("L3-3", "l3-3-hospitals", 7),
    ],
  },
  {
    level_id: "L4",
    name: "Don't split",
    puzzles: [
      readPuzzleWith("L4-1", "t2-freethrows"),
      readPuzzleWith("L4-2", "t3-tutoring"),
      readPuzzleWith("L4-3", "l4-3-districts"),
    ],
  },
  {
    level_id: "L5",
    name: "Front page",
    puzzles: [finalPuzzle],
  },
];

export const gameManifest: GameManifest = {
  content_version: "v1.0-test",
  levels: gameLevels,
};

export const allPuzzles: readonly GamePuzzle[] = gameLevels.flatMap((level) => level.puzzles);

export const allPuzzleIds: readonly string[] = allPuzzles.map((puzzle) => puzzle.puzzle_id);
