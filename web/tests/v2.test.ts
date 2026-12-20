import { expect, it } from "vitest";
import { previewMove } from "../src/ui/interaction";

const cells = {
  A: { mild: { passes: 2, size: 2 }, severe: { passes: 1, size: 3 } },
  B: { mild: { passes: 1, size: 2 }, severe: { passes: 0, size: 3 } },
};
const move = { type: "move", program: "A", passFrom: "mild", passTo: "severe" } as const;

it("previews one exchange and preserves the original table for rollback", () => {
  const next = previewMove(cells, move);
  expect(next.A).toEqual({ mild: { passes: 1, size: 2 }, severe: { passes: 2, size: 3 } });
  expect(next.B).toBe(cells.B);
  expect(cells.A.mild.passes).toBe(2);
  expect(cells.A.severe.passes).toBe(1);
});

it("skips invalid exchanges into a full group or from an empty group", () => {
  const reverse = { ...move, passFrom: "severe", passTo: "mild" };
  expect(previewMove(cells, reverse)).toBe(cells);
  expect(previewMove(cells, { ...reverse, program: "B" })).toBe(cells);
});
