/**
 * Deterministic seeded non-parametric participant-level bootstrap (10,000 resamples).
 * Uses exact Frac values so constant-gain fixtures stay identically [c, c] with zero float drift.
 */

import {
  cmpFrac,
  divFrac,
  frac,
  fracToNumber,
  subFrac,
  addFrac,
  ZERO,
  type Frac,
} from "./rational.js";
import type { BootstrapInterval } from "./types.js";

/** Mulberry32 deterministic 32-bit PRNG returning integer in [0, maxExclusive). */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function nextIndex(rng: () => number, length: number): number {
  return Math.floor(rng() * length);
}

function resampleMean(values: readonly Frac[], rng: () => number): Frac {
  const n = values.length;
  let sum = ZERO;
  for (let i = 0; i < n; i += 1) {
    sum = addFrac(sum, values[nextIndex(rng, n)]!);
  }
  return divFrac(sum, frac(n, 1));
}

function percentileFromSorted(sorted: readonly Frac[], pNum: number, pDen: number): Frac {
  // Nearest-rank style index at exact rational position: floor((k - 1) * p)
  // For k = 10,000: p = 0.025 -> index 249; p = 0.975 -> index 9749.
  const k = sorted.length;
  const idx = Math.min(k - 1, Math.max(0, Math.floor(((k - 1) * pNum) / pDen)));
  return sorted[idx]!;
}

/**
 * Participant-level 95% percentile bootstrap interval for a single arm's mean.
 */
export function bootstrapMeanCi(
  values: readonly Frac[],
  seed: number,
  resamples = 10_000,
): BootstrapInterval | null {
  if (values.length === 0) return null;
  if (resamples <= 0) {
    throw new Error("resamples must be positive");
  }
  const rng = createSeededRng(seed);
  const means: Frac[] = new Array<Frac>(resamples);
  for (let r = 0; r < resamples; r += 1) {
    means[r] = resampleMean(values, rng);
  }
  means.sort(cmpFrac);
  const low = percentileFromSorted(means, 25, 1000);
  const high = percentileFromSorted(means, 975, 1000);
  return {
    seed,
    resamples,
    low,
    high,
    lowNumber: fracToNumber(low),
    highNumber: fracToNumber(high),
  };
}

/**
 * Stratified participant-level 95% percentile bootstrap interval for mean(armA) - mean(armB).
 * Resamples whole participants independently within each arm.
 */
export function bootstrapDiffMeansCi(
  armA: readonly Frac[],
  armB: readonly Frac[],
  seed: number,
  resamples = 10_000,
): BootstrapInterval | null {
  if (armA.length === 0 || armB.length === 0) return null;
  if (resamples <= 0) {
    throw new Error("resamples must be positive");
  }
  const rng = createSeededRng(seed);
  const diffs: Frac[] = new Array<Frac>(resamples);
  for (let r = 0; r < resamples; r += 1) {
    const mA = resampleMean(armA, rng);
    const mB = resampleMean(armB, rng);
    diffs[r] = subFrac(mA, mB);
  }
  diffs.sort(cmpFrac);
  const low = percentileFromSorted(diffs, 25, 1000);
  const high = percentileFromSorted(diffs, 975, 1000);
  return {
    seed,
    resamples,
    low,
    high,
    lowNumber: fracToNumber(low),
    highNumber: fracToNumber(high),
  };
}
