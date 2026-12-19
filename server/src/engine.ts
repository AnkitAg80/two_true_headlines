import type { EngineApi } from "./types.js";
import { fallbackEngine } from "./fallback-engine.js";

/**
 * Single engine port used by every server module.
 *
 * While @tth/engine is being built in parallel this points at the
 * contract-faithful local implementation. Once engine/src/index.ts lands this
 * module is switched to the real package (same operation names and shapes).
 */
export const engine: EngineApi = fallbackEngine;
