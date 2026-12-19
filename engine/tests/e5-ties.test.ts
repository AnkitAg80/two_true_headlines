import { describe, expect, it } from "vitest";
import { checkGoal, PROGRAMS, rates, type Cells, type State } from "../src/index";
import { MAIN_LEVELS, mainCase, mainStateFromPair } from "./fixtures";

function makeState(cells: Cells): State {
  return { programs: [...PROGRAMS], levels: MAIN_LEVELS, cells };
}

describe("E5 strict comparisons and ties", () => {
  it("rejects (9,31), where the weak group ties at 60%", () => {
    const state = mainStateFromPair(9, 31);
    const exact = rates(state);
    expect(exact.perLevel.A.adv).toEqual({ n: 9, d: 10 });
    expect(exact.perLevel.B.adv).toEqual({ n: 31, d: 40 });
    expect(exact.perLevel.A.fnd).toEqual({ n: 24, d: 40 });
    expect(exact.perLevel.B.fnd).toEqual({ n: 6, d: 10 });
    expect(exact.perLevel.A.fnd.n * exact.perLevel.B.fnd.d).toBe(
      exact.perLevel.B.fnd.n * exact.perLevel.A.fnd.d,
    );

    const goal = checkGoal(state, mainCase.goal);
    expect(goal.perLevel).toEqual({ adv: true, fnd: false });
    expect(goal.overallHolds).toBe(true);
    expect(goal.met).toBe(false);
  });

  it("rejects a strong-group tie while the weak group and overall hold", () => {
    const state = makeState({
      A: { adv: { size: 10, passes: 8 }, fnd: { size: 40, passes: 25 } },
      B: { adv: { size: 40, passes: 32 }, fnd: { size: 10, passes: 5 } },
    });
    const exact = rates(state);
    expect(exact.perLevel.A.adv.n * exact.perLevel.B.adv.d).toBe(
      exact.perLevel.B.adv.n * exact.perLevel.A.adv.d,
    );

    const goal = checkGoal(state, mainCase.goal);
    expect(goal.perLevel).toEqual({ adv: false, fnd: true });
    expect(goal.overallHolds).toBe(true);
    expect(goal.met).toBe(false);
  });

  it("rejects an overall tie even when A wins both groups strictly", () => {
    const state = makeState({
      A: { adv: { size: 10, passes: 8 }, fnd: { size: 40, passes: 25 } },
      B: { adv: { size: 40, passes: 31 }, fnd: { size: 10, passes: 2 } },
    });
    const exact = rates(state);
    expect(exact.overall.A).toEqual({ n: 33, d: 50 });
    expect(exact.overall.B).toEqual({ n: 33, d: 50 });

    const goal = checkGoal(state, mainCase.goal);
    expect(goal.perLevel).toEqual({ adv: true, fnd: true });
    expect(goal.overallHolds).toBe(false);
    expect(goal.met).toBe(false);
  });

  it("still accepts a strict win one step above the weak tie", () => {
    const state = mainStateFromPair(8, 31);
    const goal = checkGoal(state, mainCase.goal);
    expect(goal.perLevel).toEqual({ adv: true, fnd: true });
    expect(goal.overallHolds).toBe(true);
    expect(goal.met).toBe(true);
  });
});
