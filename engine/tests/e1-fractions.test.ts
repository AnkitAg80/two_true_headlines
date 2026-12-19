import { describe, expect, it } from "vitest";
import {
  compareFractions,
  EngineError,
  initialState,
  rates,
  type BuildCase,
  type Cells,
} from "../src/index";
import { fixedReversalCase, mainCase } from "./fixtures";

describe("E1 exact fractions before rounding", () => {
  it("reads 31/40 = 77.5% as strictly below 8/10 = 80%", () => {
    expect(compareFractions({ n: 31, d: 40 }, { n: 8, d: 10 })).toBe(-1);
    expect(compareFractions({ n: 8, d: 10 }, { n: 31, d: 40 })).toBe(1);
    expect(compareFractions({ n: 8, d: 10 }, { n: 32, d: 40 })).toBe(0);
  });

  it("keeps pooled rates 33/50 and 37/50 exact and compares them", () => {
    const state = initialState(mainCase);
    const exact = rates(state);

    expect(exact.perLevel.A.adv).toEqual({ n: 7, d: 10 });
    expect(exact.perLevel.A.fnd).toEqual({ n: 26, d: 40 });
    expect(exact.perLevel.B.adv).toEqual({ n: 30, d: 40 });
    expect(exact.perLevel.B.fnd).toEqual({ n: 7, d: 10 });
    expect(exact.overall.A).toEqual({ n: 33, d: 50 });
    expect(exact.overall.B).toEqual({ n: 37, d: 50 });
    expect(compareFractions(exact.overall.A, exact.overall.B)).toBe(-1);
  });

  it("preserves original counts in fixed-case rates rather than reducing", () => {
    const exact = rates(initialState(fixedReversalCase));
    expect(exact.overall.A).toEqual({ n: 220, d: 300 });
    expect(exact.overall.B).toEqual({ n: 275, d: 320 });
  });

  it("rejects zero sizes and unsafe counts", () => {
    const withCells = (cells: Cells): BuildCase => ({ ...mainCase, start: cells });

    expect(() =>
      initialState(
        withCells({
          A: { adv: { size: 0, passes: 0 }, fnd: { size: 40, passes: 26 } },
          B: { adv: { size: 40, passes: 30 }, fnd: { size: 10, passes: 7 } },
        }),
      ),
    ).toThrow(EngineError);

    expect(() =>
      initialState(
        withCells({
          A: { adv: { size: 10, passes: -1 }, fnd: { size: 40, passes: 26 } },
          B: { adv: { size: 40, passes: 30 }, fnd: { size: 10, passes: 7 } },
        }),
      ),
    ).toThrow(EngineError);

    expect(() =>
      initialState(
        withCells({
          A: { adv: { size: 10, passes: 11 }, fnd: { size: 40, passes: 26 } },
          B: { adv: { size: 40, passes: 30 }, fnd: { size: 10, passes: 7 } },
        }),
      ),
    ).toThrow(EngineError);

    expect(() =>
      initialState(
        withCells({
          A: { adv: { size: Number.MAX_SAFE_INTEGER + 1, passes: 1 }, fnd: { size: 40, passes: 26 } },
          B: { adv: { size: 40, passes: 30 }, fnd: { size: 10, passes: 7 } },
        }),
      ),
    ).toThrow(EngineError);
  });

  it("rejects sums beyond the safe integer range", () => {
    const huge = Number.MAX_SAFE_INTEGER;
    expect(() =>
      initialState({
        ...mainCase,
        start: {
          A: {
            adv: { size: huge, passes: huge },
            fnd: { size: huge, passes: 0 },
          },
          B: {
            adv: { size: 40, passes: 30 },
            fnd: { size: 10, passes: 7 },
          },
        },
      }),
    ).toThrow(EngineError);
  });

  it("uses BigInt cross-products beyond safe floating-point precision", () => {
    const m = 9_007_199_254_740_992n; // 2^53
    // (m-1)/m is greater than (m-2)/(m-1) by exactly 1/(m(m-1)).
    const left = { n: Number(m - 1n), d: Number(m) };
    const right = { n: Number(m - 2n), d: Number(m - 1n) };
    expect(left.n * right.d).toBeGreaterThan(Number.MAX_SAFE_INTEGER);
    expect(compareFractions(left, right)).toBe(1);
    expect(compareFractions(right, left)).toBe(-1);
    // Floating-point evaluation rounds both ratios to the same value.
    expect(left.n / left.d).toBe(right.n / right.d);

    expect(compareFractions({ n: 1, d: 9_007_199_254_740_991 }, { n: 2, d: 9_007_199_254_740_990 })).toBe(-1);
  });

  it("rejects malformed fractions", () => {
    expect(() => compareFractions({ n: 1, d: 0 }, { n: 1, d: 2 })).toThrow(EngineError);
    expect(() => compareFractions({ n: -1, d: 2 }, { n: 1, d: 2 })).toThrow(EngineError);
    expect(() => compareFractions({ n: Number.MAX_SAFE_INTEGER + 1, d: 2 }, { n: 1, d: 2 })).toThrow(EngineError);
  });
});
