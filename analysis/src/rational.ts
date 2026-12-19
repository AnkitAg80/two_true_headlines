/**
 * Exact rational arithmetic using BigInt.
 * Used for all threshold decisions and exact proportions in @tth/analysis
 * so no floating-point error can ever flip a decision rule.
 */

export interface Frac {
  readonly n: bigint;
  readonly d: bigint;
}

function absBigInt(x: bigint): bigint {
  return x < 0n ? -x : x;
}

export function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = absBigInt(a);
  let y = absBigInt(b);
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

export function frac(n: bigint | number, d: bigint | number = 1n): Frac {
  const num = typeof n === "bigint" ? n : BigInt(n);
  const den = typeof d === "bigint" ? d : BigInt(d);
  if (den === 0n) {
    throw new Error("Denominator cannot be zero");
  }
  const sign = den < 0n ? -1n : 1n;
  const g = gcdBigInt(num, den);
  return { n: (sign * num) / g, d: (sign * den) / g };
}

export const ZERO: Frac = { n: 0n, d: 1n };

export function addFrac(a: Frac, b: Frac): Frac {
  return frac(a.n * b.d + b.n * a.d, a.d * b.d);
}

export function subFrac(a: Frac, b: Frac): Frac {
  return frac(a.n * b.d - b.n * a.d, a.d * b.d);
}

export function mulFrac(a: Frac, b: Frac): Frac {
  return frac(a.n * b.n, a.d * b.d);
}

export function divFrac(a: Frac, b: Frac): Frac {
  if (b.n === 0n) {
    throw new Error("Division by zero fraction");
  }
  return frac(a.n * b.d, a.d * b.n);
}

/** Returns -1 if a < b, 0 if a == b, 1 if a > b. */
export function cmpFrac(a: Frac, b: Frac): -1 | 0 | 1 {
  const lhs = a.n * b.d;
  const rhs = b.n * a.d;
  if (lhs < rhs) return -1;
  if (lhs > rhs) return 1;
  return 0;
}

export function gtFrac(a: Frac, b: Frac): boolean {
  return cmpFrac(a, b) > 0;
}

export function gteFrac(a: Frac, b: Frac): boolean {
  return cmpFrac(a, b) >= 0;
}

export function ltFrac(a: Frac, b: Frac): boolean {
  return cmpFrac(a, b) < 0;
}

export function lteFrac(a: Frac, b: Frac): boolean {
  return cmpFrac(a, b) <= 0;
}

export function eqFrac(a: Frac, b: Frac): boolean {
  return cmpFrac(a, b) === 0;
}

export function meanFracs(values: readonly Frac[]): Frac | null {
  if (values.length === 0) return null;
  let sum = ZERO;
  for (const v of values) {
    sum = addFrac(sum, v);
  }
  return divFrac(sum, frac(values.length, 1));
}

/**
 * Parse a decimal string (e.g. "123.456" or "600") into an exact Frac.
 */
export function parseDecimalToFrac(raw: string): Frac {
  const s = raw.trim();
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(s);
  if (!m) {
    throw new Error(`Invalid numeric string: "${raw}"`);
  }
  const sign = m[1] === "-" ? -1n : 1n;
  const whole = m[2] ?? "0";
  const dec = m[3] ?? "";
  const scale = 10n ** BigInt(dec.length);
  const digits = BigInt(whole + dec);
  return frac(sign * digits, scale);
}

/** Convert an exact Frac to a JS number for display only (never for decisions). */
export function fracToNumber(f: Frac): number {
  return Number(f.n) / Number(f.d);
}

/** Format an exact Frac as "n/d" (or "n" when d == 1). */
export function formatFracExact(f: Frac): string {
  return f.d === 1n ? `${f.n}` : `${f.n}/${f.d}`;
}

/** Format a Frac as a fixed-decimal percentage string for display only. */
export function formatFracPct(f: Frac | null, decimals = 1): string {
  if (f === null) return "n/a";
  return `${(fracToNumber(f) * 100).toFixed(decimals)}%`;
}

/** Format a Frac as a fixed-decimal number string for display only. */
export function formatFracDecimal(f: Frac | null, decimals = 2): string {
  if (f === null) return "n/a";
  return fracToNumber(f).toFixed(decimals);
}
