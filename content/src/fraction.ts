/** Exact non-negative rational arithmetic. No floats in comparisons. */

export function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

export interface Q {
  n: number;
  d: number;
}

export function q(n: number, d: number): Q {
  if (d === 0) throw new Error("zero denominator");
  const g = gcd(n, d);
  const sign = d < 0 ? -1 : 1;
  return { n: (sign * n) / g, d: (sign * d) / g };
}

export function cmpQ(a: Q, b: Q): number {
  const left = a.n * b.d;
  const right = b.n * a.d;
  return left === right ? 0 : left > right ? 1 : -1;
}

export function rate(passes: number, size: number): Q {
  return q(passes, size);
}

/** Half-up to `digits` decimal places. Integer division only. */
export function formatPercent(passes: number, size: number, digits: number): string {
  const pow = 10 ** digits;
  const num = passes * 100 * pow;
  const rounded = Math.floor((num + Math.floor(size / 2)) / size);
  const whole = Math.floor(rounded / pow);
  const frac = String(rounded % pow).padStart(digits, "0");
  return `${whole}.${frac}`;
}
