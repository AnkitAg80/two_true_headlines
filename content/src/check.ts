import { round3, round4, round5, scoreAttack, type AttackReport } from "./attacks.js";
import { analyzeBuild, overallWinner, programWinsEvery, strictlyGreater } from "./search.js";
import { LIMITATIONS, RATIONALE_INDEX, distinctOverlap, hasDigit, headlines, visibleClaim, visibleQuestion, visibleStory } from "./options.js";
import type { CaseRecord, Cell, Cells, Manifest } from "./types.js";

export interface Report {
  errors: string[];
  attacks: AttackReport[];
  blindMax: number;
}

const BUILD_IDS = ["main-coaching", "l2-2-clinics", "l2-3-bootcamps", "l3-1-schools", "l3-2-tutors", "l3-3-hospitals"];
const PRACTICE = ["main-coaching", "t1-hospitals", "t2-freethrows", "t3-tutoring"];

function err(bag: string[], message: string): void {
  bag.push(message);
}

function cellsOf(item: CaseRecord): Cells {
  const cells = item.kind === "build" ? item.start : item.table;
  if (!cells) throw new Error(`${item.id} has no cells`);
  return cells;
}

function assertShape(item: CaseRecord, bag: string[]): void {
  if (item.hypothetical !== true) err(bag, `${item.id} hypothetical`);
  if (item.levels.length < 2 || item.levels.length > 3) err(bag, `${item.id} level count`);
  const ids = new Set(item.levels.map((level) => level.id));
  if (ids.size !== item.levels.length) err(bag, `${item.id} duplicate level id`);
  for (const level of item.levels) {
    if (level.id === "overall" || level.id.includes(".")) err(bag, `${item.id} bad level id ${level.id}`);
  }
  const cells = item.kind === "build" ? item.start : item.table;
  if (!cells) err(bag, `${item.id} missing cells`);
  if (item.kind === "build") {
    if (item.table || !item.start || !item.goal || item.min_swaps === undefined) err(bag, `${item.id} build fields`);
    if (item.id !== "main-coaching" && item.controlEnd) err(bag, `${item.id} unexpected controlEnd`);
  } else if (item.start || item.goal || item.controlEnd || item.min_swaps !== undefined) {
    err(bag, `${item.id} fixed case has build fields`);
  }
  if (JSON.stringify(item).includes("headlineOptions") || JSON.stringify(item).includes("evidenceOptions")) {
    err(bag, `${item.id} authored options`);
  }
  const rendered = [...headlines(item.commit.metric), ...LIMITATIONS];
  if (rendered.some(hasDigit)) err(bag, `${item.id} digit in option`);
  const width = 32 + item.commit.metric.length;
  if (headlines(item.commit.metric).some((line) => line.length !== width)) err(bag, `${item.id} headline length`);
  if (item.answerKey.limitation !== RATIONALE_INDEX[item.commit.limitation_rationale]) {
    err(bag, `${item.id} limitation index`);
  }
  if (item.commit.scope !== item.answerKey.comparison) err(bag, `${item.id} scope`);
  const nums = new Set(item.answerKey.numbers);
  if (nums.size !== 2) err(bag, `${item.id} numbers`);
}

function checkRates(item: CaseRecord, bag: string[]): void {
  const cells = cellsOf(item);
  for (const program of ["A", "B"] as const) {
    for (const level of item.levels) {
      const cell = cells[program][level.id];
      if (!cell || !item.programs[program] || cell.size < 1 || cell.passes < 0 || cell.passes > cell.size) {
        err(bag, `${item.id} cell ${program}.${level.id}`);
      }
    }
  }
  if (item.kind === "build" && item.start && bag.every((line) => !line.startsWith(item.id))) {
    if (!programWinsEvery(item.start, item.levels, "B")) err(bag, `${item.id} start groups`);
    if (overallWinner(item.start, item.levels) !== "B") err(bag, `${item.id} start overall`);
    const stats = analyzeBuild(item.start, item.levels, item.controlEnd);
    if (item.analysis.build && (stats.reachable !== item.analysis.build.reachable || stats.wins !== item.analysis.build.wins || stats.min_swaps !== item.analysis.build.min_swaps)) {
      err(bag, `${item.id} build space ${stats.reachable}/${stats.wins}/${stats.min_swaps}`);
    }
    if (stats.min_swaps !== item.min_swaps) err(bag, `${item.id} min swaps`);
    if (item.controlEnd) {
      if (!programWinsEvery(item.controlEnd, item.levels, "A") || overallWinner(item.controlEnd, item.levels) !== "B") {
        err(bag, `${item.id} controlEnd not a win`);
      }
      if (stats.control_swaps !== 4) err(bag, `${item.id} control distance`);
    }
  }
}

function groupWinner(item: CaseRecord, cells: Cells): "A" | "B" | "mixed" | "tie" {
  let who: "A" | "B" | null = null;
  for (const level of item.levels) {
    const a = cells.A[level.id];
    const b = cells.B[level.id];
    if (!a || !b) return "mixed";
    if (!strictlyGreater(a, b) && !strictlyGreater(b, a)) return "tie";
    const lead = strictlyGreater(a, b) ? "A" : "B";
    if (who && who !== lead) return "mixed";
    who = lead;
  }
  return who ?? "mixed";
}

function checkKey(item: CaseRecord, bag: string[]): void {
  if (item.kind === "build") {
    if (item.answerKey.headline !== 2 || item.answerKey.comparison !== "by_level") err(bag, `${item.id} build key`);
    const [left, right] = item.answerKey.numbers;
    if (!left?.endsWith(`.${item.commit.focal_row}`) || !right?.endsWith(`.${item.commit.focal_row}`)) err(bag, `${item.id} focal cites`);
    if (item.controlEnd && groupWinner(item, item.controlEnd) !== "A") err(bag, `${item.id} control groups`);
    return;
  }
  const cells = cellsOf(item);
  const groups = groupWinner(item, cells);
  const overall = overallWinner(cells, item.levels);
  const key = item.answerKey;
  if (key.comparison === "by_level") {
    if (groups !== "A" && groups !== "B") err(bag, `${item.id} mixed groups`);
    if ((groups === "A" && key.headline !== 2) || (groups === "B" && key.headline !== 3)) err(bag, `${item.id} group headline`);
    if (!item.commit.focal_row) err(bag, `${item.id} focal`);
  } else {
    if ((overall === "A" && key.headline !== 0) || (overall === "B" && key.headline !== 1)) err(bag, `${item.id} overall headline`);
    if (item.commit.focal_row !== null) err(bag, `${item.id} focal set`);
  }
  const [left, right] = key.numbers;
  if (key.comparison === "overall" && left !== "A.overall" && right !== "B.overall") err(bag, `${item.id} overall cites`);
  if (key.comparison === "by_level" && (!left?.endsWith(`.${item.commit.focal_row}`) || !right?.endsWith(`.${item.commit.focal_row}`))) {
    err(bag, `${item.id} focal cites`);
  }
}

function permutations(n: number): number[][] {
  const out: number[][] = [];
  const used = Array.from({ length: n }, () => false);
  const cur: number[] = [];
  function rec(): void {
    if (cur.length === n) {
      out.push(cur.slice());
      return;
    }
    for (let i = 0; i < n; i++) {
      if (used[i]) continue;
      used[i] = true;
      cur.push(i);
      rec();
      cur.pop();
      used[i] = false;
    }
  }
  rec();
  return out;
}

const PERMS = permutations(4);

function blind(items: CaseRecord[], field: "headline" | "limitation", context: (item: CaseRecord) => string): number {
  let creditSum = 0;
  for (const item of items) {
    const options = field === "headline" ? [...headlines(item.commit.metric)] : [...LIMITATIONS];
    const key = field === "headline" ? item.answerKey.headline : item.answerKey.limitation;
    const lens = options.map((line) => line.length);
    const longest = Math.max(...lens);
    const shortest = Math.min(...lens);
    if (shortest === 0 || longest / shortest > 1.15) return 1;
    const scores = options.map((line) => distinctOverlap(line, context(item)));
    const best = Math.max(...scores);
    const tied = scores.map((score, index) => (score === best ? index : -1)).filter((index) => index >= 0);
    creditSum += tied.includes(key) ? 1 / tied.length : 0;
  }
  return creditSum / items.length;
}

export function validateLibrary(items: CaseRecord[], manifest: Manifest): Report {
  const bag: string[] = [];
  if (items.length !== 24) err(bag, `count ${items.length}`);
  const ids = new Set(items.map((item) => item.id));
  if (ids.size !== 24) err(bag, "duplicate ids");
  const forms = [...manifest.forms.A, ...manifest.forms.B, ...manifest.forms.D];
  if (new Set(forms).size !== 9) err(bag, "form membership");
  const gameIds = manifest.game.levels.flatMap((level) => level.puzzles.flatMap((puzzle) => puzzle.case_ids));
  if (gameIds.length !== 15 || new Set(gameIds).size !== 15) err(bag, "game cases");
  for (const id of forms) if (gameIds.includes(id)) err(bag, `${id} in game and test`);
  for (const id of gameIds) {
    const item = items.find((row) => row.id === id);
    if (!item || item.kind === "test") err(bag, `${id} game kind`);
  }
  for (const id of forms) {
    const item = items.find((row) => row.id === id);
    if (!item || item.kind !== "test") err(bag, `${id} test kind`);
  }
  if (manifest.practice_ids.join() !== PRACTICE.join()) err(bag, "practice path");
  const puzzles = manifest.game.levels.reduce((n, level) => n + level.puzzles.length, 0);
  if (puzzles !== 13) err(bag, "puzzle count");
  for (const item of items) {
    assertShape(item, bag);
    const ready = item.levels.every((level) => {
      const cells = item.kind === "build" ? item.start : item.table;
      return Boolean(cells?.A[level.id] && cells.B[level.id]);
    });
    if (ready) {
      checkRates(item, bag);
      checkKey(item, bag);
    } else {
      err(bag, `${item.id} unresolved cells`);
    }
  }
  for (const id of BUILD_IDS) if (!items.some((item) => item.id === id && item.kind === "build")) err(bag, `missing ${id}`);
  const tests = items.filter((item) => item.kind === "test");
  const attacks = [
    scoreAttack("round3-abstain", tests, (item) => round3(item, "abstain")),
    scoreAttack("round3-defaultA", tests, (item) => round3(item, "defaultA")),
    scoreAttack("round4", tests, (item) => round4(item, false)),
    scoreAttack("round5", tests, (item) => round5(item)),
  ];
  for (const attack of attacks) {
    if (attack.subgroupHeadlines > 2) err(bag, `${attack.name} subgroup headlines ${attack.subgroupHeadlines}/4`);
    if (attack.subgroupNumbers.hits > attack.subgroupNumbers.expected) {
      err(bag, `${attack.name} subgroup-numbers ${attack.subgroupNumbers.hits} > ${attack.subgroupNumbers.expected}`);
    }
  }
  const blindMax = Math.max(
    blind(items, "headline", visibleQuestion),
    blind(items, "headline", visibleClaim),
    blind(items, "headline", visibleStory),
    blind(items, "limitation", visibleQuestion),
    blind(items, "limitation", visibleClaim),
    blind(items, "limitation", visibleStory),
  );
  if (blindMax > 0.3) err(bag, `blind ${blindMax}`);
  return { errors: bag, attacks, blindMax };
}

export function corrupt(item: CaseRecord, how: "count" | "key" | "label" | "level"): CaseRecord {
  const copy = structuredClone(item);
  if (how === "count") {
    const cells = copy.table ?? copy.start;
    const level = copy.levels[0];
    const cell: Cell | undefined = level ? cells?.A[level.id] : undefined;
    if (cell) cell.passes = cell.size + 1;
  } else if (how === "key") {
    copy.answerKey.headline = copy.answerKey.headline === 0 ? 1 : 0;
  } else if (how === "label") {
    copy.programs.A = "";
  } else if (copy.levels[0]) {
    copy.levels[0].id = "overall";
  }
  return copy;
}
