import { describe, expect, it } from "vitest";
import { awardStars, metrics, replay, unlockedLevels, type EngineEvent, type GameManifest, type GamePuzzle, type StoryResult } from "../src/index";
import { mainCase } from "./fixtures";

function story(partial: Partial<StoryResult> & Pick<StoryResult, "case_id">): StoryResult {
  return {
    first_score: 4,
    hints: 0,
    opened_breakdown: true,
    ...partial,
  };
}

const readPuzzle: GamePuzzle = {
  puzzle_id: "L1-1",
  case_ids: ["t1"],
  hint_policy: "disabled",
};

const buildPuzzle: GamePuzzle = {
  puzzle_id: "L2-1",
  case_ids: ["main"],
  hint_policy: "enabled",
  min_swaps: 2,
};

const finalPuzzle: GamePuzzle = {
  puzzle_id: "L5",
  case_ids: ["s1", "s2", "s3"],
  hint_policy: "disabled",
};

describe("E11 first-completion stars", () => {
  it("gives the right-call star at 3 and withholds it at 2", () => {
    expect(awardStars(readPuzzle, [story({ case_id: "t1", first_score: 2 })]).right_call).toBe(false);
    expect(awardStars(readPuzzle, [story({ case_id: "t1", first_score: 3 })]).right_call).toBe(true);
  });

  it("gives on-your-own only when zero hints were shown", () => {
    expect(awardStars(readPuzzle, [story({ case_id: "t1", hints: 0 })]).on_your_own).toBe(true);
    expect(awardStars(readPuzzle, [story({ case_id: "t1", hints: 1 })]).on_your_own).toBe(false);
  });

  it("gives looked-first on a read puzzle only when the breakdown opened before commit", () => {
    expect(awardStars(readPuzzle, [story({ case_id: "t1", opened_breakdown: true })]).looked_first).toBe(true);
    expect(awardStars(readPuzzle, [story({ case_id: "t1", opened_breakdown: false })]).looked_first).toBe(false);
  });

  it("gives looked-first on a build at twice the minimum and withholds it one move over", () => {
    const atLimit = story({ case_id: "main", goal_reached: true, moves_to_goal: 4, opened_breakdown: false });
    const over = story({ case_id: "main", goal_reached: true, moves_to_goal: 5, opened_breakdown: false });
    expect(awardStars(buildPuzzle, [atLimit]).looked_first).toBe(true);
    expect(awardStars(buildPuzzle, [over]).looked_first).toBe(false);
  });

  it("withholds looked-first when the goal was lost before acceptance", () => {
    const lost = story({ case_id: "main", goal_reached: false, moves_to_goal: 2, opened_breakdown: false });
    expect(awardStars(buildPuzzle, [lost]).looked_first).toBe(false);
  });

  it("awards a final star only when all three stories qualify", () => {
    const good = (id: string): StoryResult => story({ case_id: id, first_score: 3, hints: 0, opened_breakdown: true });
    const all = awardStars(finalPuzzle, [good("s1"), good("s2"), good("s3")]);
    expect(all).toEqual({ right_call: true, on_your_own: true, looked_first: true });

    const oneShort = awardStars(finalPuzzle, [good("s1"), good("s2"), story({ case_id: "s3", first_score: 2 })]);
    expect(oneShort.right_call).toBe(false);
    expect(oneShort.on_your_own).toBe(true);

    const missing = awardStars(finalPuzzle, [good("s1"), good("s2")]);
    expect(missing).toEqual({ right_call: false, on_your_own: false, looked_first: false });
  });

  it("treats a duplicate story submission as no award", () => {
    const twice = awardStars(readPuzzle, [story({ case_id: "t1", first_score: 4 }), story({ case_id: "t1", first_score: 4 })]);
    expect(twice).toEqual({ right_call: false, on_your_own: false, looked_first: false });
  });

  it("counts a reset, a retry move, and a clock change without giving clock points", () => {
    const events: EngineEvent[] = [
      { seq: 1, ts: 0, type: "case_open" },
      { seq: 2, ts: 1000, type: "move", move: { program: "A", passFrom: "fnd", passTo: "adv" } },
      { seq: 3, ts: 2000, type: "reset" },
      { seq: 4, ts: 5000, type: "move", move: { program: "A", passFrom: "fnd", passTo: "adv" }, goalMet: true },
      { seq: 5, ts: 8000, type: "commit_submit" },
    ];
    const first = metrics(events);
    expect(first.resets).toBe(1);
    expect(first.moves).toBe(2);
    expect(first.seconds_on_case).toBe(8);
    expect(first.seconds_to_goal).toBe(5);

    const laterClock = metrics(events.map((event) => (event.type === "commit_submit" ? { ...event, ts: 11000 } : event)));
    expect(laterClock.seconds_on_case).toBe(11);
    expect(awardStars(readPuzzle, [story({ case_id: "t1" })]).right_call).toBe(true);

    const played = replay(mainCase, "editor", events);
    const startAdv = mainCase.start.A.adv;
    const playedAdv = played.state.cells.A.adv;
    if (!startAdv || !playedAdv) throw new Error("missing advanced cell");
    expect(playedAdv.passes).toBe(startAdv.passes + 1);
  });
});

function puzzle(id: string, minSwaps?: number): GamePuzzle {
  return {
    puzzle_id: id,
    case_ids: [id],
    hint_policy: minSwaps === undefined ? "disabled" : "enabled",
    ...(minSwaps === undefined ? {} : { min_swaps: minSwaps }),
  };
}

function manifest(): GameManifest {
  const levels = [
    ["L1", "Spot it", ["L1-1", "L1-2", "L1-3"]],
    ["L2", "Build it", ["L2-1", "L2-2", "L2-3"]],
    ["L3", "Build it harder", ["L3-1", "L3-2", "L3-3"]],
    ["L4", "Don't split", ["L4-1", "L4-2", "L4-3"]],
    ["L5", "Front page", ["L5"]],
  ] as const;
  return {
    content_version: "0.4.2",
    levels: levels.map(([level_id, name, ids]) => ({
      level_id,
      name,
      puzzles: ids.map((id) => puzzle(id, id.startsWith("L2") || id.startsWith("L3") ? 2 : undefined)),
    })),
  };
}

describe("E12 level unlocks", () => {
  const game = manifest();

  it("opens only level 1 before any completion", () => {
    expect(unlockedLevels(game, { content_version: "0.4.2", puzzle_ids: [] })).toEqual(["L1"]);
  });

  it("opens the next level only after every puzzle in the previous level", () => {
    expect(unlockedLevels(game, { content_version: "0.4.2", puzzle_ids: ["L1-1", "L1-2"] })).toEqual(["L1"]);
    expect(unlockedLevels(game, { content_version: "0.4.2", puzzle_ids: ["L1-1", "L1-2", "L1-3"] })).toEqual(["L1", "L2"]);
    const throughL2 = ["L1-1", "L1-2", "L1-3", "L2-1", "L2-2", "L2-3"];
    expect(unlockedLevels(game, { content_version: "0.4.2", puzzle_ids: throughL2 })).toEqual(["L1", "L2", "L3"]);
    const throughL4 = [...throughL2, "L3-1", "L3-2", "L3-3", "L4-1", "L4-2", "L4-3"];
    expect(unlockedLevels(game, { content_version: "0.4.2", puzzle_ids: throughL4 })).toEqual(["L1", "L2", "L3", "L4", "L5"]);
  });

  it("counts a zero-star completion toward unlock and ignores a duplicate id", () => {
    const zero = awardStars(readPuzzle, [story({ case_id: "t1", first_score: 0, hints: 1, opened_breakdown: false })]);
    expect(zero).toEqual({ right_call: false, on_your_own: false, looked_first: false });
    const once = unlockedLevels(game, { content_version: "0.4.2", puzzle_ids: ["L1-1", "L1-2", "L1-3"] });
    const twice = unlockedLevels(game, { content_version: "0.4.2", puzzle_ids: ["L1-1", "L1-1", "L1-2", "L1-3"] });
    expect(twice).toEqual(once);
  });

  it("ignores a stale content version and does not let stars gate levels", () => {
    const all = game.levels.flatMap((level) => level.puzzles.map((item) => item.puzzle_id));
    expect(unlockedLevels(game, { content_version: "old", puzzle_ids: all })).toEqual(["L1"]);
    expect(unlockedLevels(game, { content_version: "0.4.2", puzzle_ids: all })).toEqual(["L1", "L2", "L3", "L4", "L5"]);
  });

  it("caps a perfect game at 39 stars", () => {
    let stars = 0;
    for (const level of game.levels) {
      for (const item of level.puzzles) {
        const results = item.case_ids.map((case_id) =>
          story({
            case_id,
            first_score: 4,
            hints: 0,
            opened_breakdown: true,
            goal_reached: true,
            moves_to_goal: item.min_swaps,
          }),
        );
        const award = awardStars(item, results);
        stars += Number(award.right_call) + Number(award.on_your_own) + Number(award.looked_first);
      }
    }
    expect(stars).toBe(39);
  });
});
