import { describe, expect, it } from "vitest";
import {
  applyMove,
  checkGoal,
  initialState,
  PROGRAMS,
  rates,
  type State,
} from "../src/index";
import { cellsFromMainPair, mainCase, mainStateFromPair } from "./fixtures";

function pairKey(state: State): string {
  const a = state.cells.A.adv;
  const b = state.cells.B.adv;
  if (!a || !b) throw new Error("main state is missing adv cells");
  return `${a.passes},${b.passes}`;
}

/** Independent exact-ratio enumeration; does not call the engine. */
function independentWin(aAdv: number, bAdv: number): boolean {
  const aFnd = 33 - aAdv;
  const bFnd = 37 - bAdv;
  const advHolds = BigInt(aAdv) * 40n > BigInt(bAdv) * 10n; // a/10 > b/40
  const fndHolds = BigInt(aFnd) * 10n > BigInt(bFnd) * 40n; // (33-a)/40 > (37-b)/10
  return advHolds && fndHolds;
}

describe("E4 all 121 states of the main build", () => {
  const start = initialState(mainCase);

  it("reaches every (A.adv, B.adv) pair from (7,30) by legal swaps", () => {
    const distances = new Map<string, number>([[pairKey(start), 0]]);
    const queue: State[] = [start];
    let head = 0;

    while (head < queue.length) {
      const state = queue[head];
      head += 1;
      if (!state) break;
      const distance = distances.get(pairKey(state));
      if (distance === undefined) throw new Error("queue state has no distance");

      for (const program of PROGRAMS) {
        for (const from of mainCase.levels) {
          for (const to of mainCase.levels) {
            if (from.id === to.id) continue;
            const result = applyMove(state, {
              program,
              passFrom: from.id,
              passTo: to.id,
            });
            if (!result.ok) continue;
            const nextKey = pairKey(result.state);
            if (!distances.has(nextKey)) {
              distances.set(nextKey, distance + 1);
              queue.push(result.state);
            }
          }
        }
      }
    }

    expect(distances.size).toBe(121);
    expect(distances.size).toBe(11 * 11);

    // Independent enumeration of the bounded fixed-sum pass vectors.
    const independentWins = new Set<string>();
    let enumerated = 0;
    for (let a = 0; a <= 10; a += 1) {
      for (let b = 27; b <= 37; b += 1) {
        enumerated += 1;
        if (independentWin(a, b)) independentWins.add(`${a},${b}`);
      }
    }
    expect(enumerated).toBe(121);
    expect(independentWins.size).toBe(11);

    const engineWins = new Set<string>();
    const compactWins = new Set<string>();
    for (const key of distances.keys()) {
      const [aText, bText] = key.split(",");
      const state = mainStateFromPair(Number(aText), Number(bText));
      const goal = checkGoal(state, mainCase.goal);
      if (goal.met) {
        engineWins.add(key);
        compactWins.add(key);
      }
    }

    expect(engineWins.size).toBe(11);
    expect([...engineWins].sort()).toEqual([...independentWins].sort());

    // Mentioned by content.md §2.1: (8,31), (9,32)...(10,37).
    expect(compactWins.has("8,31")).toBe(true);
    expect(compactWins.has("9,32")).toBe(true);
    expect(compactWins.has("10,37")).toBe(true);

    // Unique shortest win (8,31) in two moves.
    const winDistances = [...engineWins].map((key) => ({
      key,
      distance: distances.get(key) as number,
    }));
    winDistances.sort((left, right) => left.distance - right.distance || left.key.localeCompare(right.key));
    expect(winDistances[0]).toEqual({ key: "8,31", distance: 2 });
    expect(winDistances.filter((entry) => entry.distance === 2)).toHaveLength(1);

    // Control endpoint (9,32) is a win at minimum four moves.
    expect(winDistances.some((entry) => entry.key === "9,32")).toBe(true);
    expect(distances.get("9,32")).toBe(4);
    expect(independentWin(9, 32)).toBe(true);

    // Control end table matches (9,32) exactly.
    expect(cellsFromMainPair(9, 32)).toEqual(mainCase.controlEnd);
    expect(checkGoal(mainStateFromPair(9, 32), mainCase.goal).met).toBe(true);

    // Pooled totals never move while traversing.
    const startRates = rates(start);
    const controlRates = rates(mainStateFromPair(9, 32));
    expect(controlRates.overall).toEqual(startRates.overall);
    expect(startRates.overall).toEqual({ A: { n: 33, d: 50 }, B: { n: 37, d: 50 } });
  });
});
