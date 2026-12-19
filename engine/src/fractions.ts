import type { Fraction } from "./types";
import { EngineError } from "./validation";

/**
 * Compare two exact fractions using integer cross-products. BigInt keeps
 * the comparison exact even when n1*d2 exceeds Number.MAX_SAFE_INTEGER.
 */
export function compareFractions(left: Fraction, right: Fraction): -1 | 0 | 1 {
  assertFraction(left);
  assertFraction(right);

  const leftProduct = BigInt(left.n) * BigInt(right.d);
  const rightProduct = BigInt(right.n) * BigInt(left.d);
  if (leftProduct < rightProduct) return -1;
  if (leftProduct > rightProduct) return 1;
  return 0;
}

export function fractionsEqual(left: Fraction, right: Fraction): boolean {
  return compareFractions(left, right) === 0;
}

export function assertFraction(value: Fraction): void {
  if (
    typeof value !== "object" ||
    value === null ||
    !Number.isSafeInteger(value.n) ||
    value.n < 0 ||
    !Number.isSafeInteger(value.d) ||
    value.d <= 0
  ) {
    throw new EngineError("invalid_fraction", "fraction requires safe non-negative n and positive safe d");
  }
}
