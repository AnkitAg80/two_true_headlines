import { describe, expect, it } from "vitest";
import { HINTS, initialState, selectHint } from "../src/index";
import { mainCase } from "./fixtures";

describe("E7 reviewed hints only", () => {
  it("offers exactly three reviewed Socratic questions with stable ids", () => {
    expect(HINTS).toHaveLength(3);
    expect(HINTS.map((hint) => hint.id)).toEqual(["hint-1", "hint-2", "hint-3"]);
    expect(new Set(HINTS.map((hint) => hint.text)).size).toBe(3);

    expect(HINTS[0]?.text).toBe(
      "Look at the group sizes. Which program has far more people in the highest-performing group?",
    );
    expect(HINTS[1]?.text).toBe(
      "In the original table, the top group succeeds more often than the groups beneath it. What happens to a program's combined rate when most of its cases sit in that top group?",
    );
    expect(HINTS[2]?.text).toBe(
      "Inside one program, totals stay locked. What happens to each group's rate when a pass and a fail trade places across groups?",
    );
  });

  it("contains no worked moves, target counts, figures or implied directions", () => {
    for (const hint of HINTS) {
      expect(hint.text).not.toMatch(/[0-9%]/);
      expect(hint.text).not.toMatch(/\b(adv|fnd|strong|mid|weak|main-coaching)\b/i);
      expect(hint.text).not.toMatch(/\b(swap|move|transfer|increase|decrease|raise|lower|should)\b/i);
    }
  });

  it("walks the ladder once per hint and returns null when exhausted", () => {
    const state = initialState(mainCase);
    expect(selectHint(state, [])).toBe("hint-1");
    expect(selectHint(state, ["hint-1"])).toBe("hint-2");
    expect(selectHint(state, ["hint-1", "hint-2"])).toBe("hint-3");
    expect(selectHint(state, ["hint-1", "hint-2", "hint-3"])).toBeNull();

    // Out-of-order and unknown history entries are ignored.
    expect(selectHint(state, ["unknown", "hint-2"])).toBe("hint-1");
    expect(selectHint(state, ["hint-1", "hint-1"])).toBe("hint-2");
  });

  it("suppresses hints when disabled, including pilot settings", () => {
    const state = initialState(mainCase);
    expect(selectHint(state, [], { enabled: false })).toBeNull();
    expect(selectHint(state, ["hint-1"], { enabled: false })).toBeNull();
    expect(selectHint(state, [], { enabled: true })).toBe("hint-1");
  });
});
