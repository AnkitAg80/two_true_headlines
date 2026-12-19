import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CASES } from "../src/cases.js";
import { corrupt, validateLibrary } from "../src/check.js";
import { MANIFEST } from "../src/manifest.js";

describe("content library", () => {
  it("gates only the four matched subgroup headlines", () => {
    const report = validateLibrary(CASES, MANIFEST);
    expect(report.errors.filter((line) => line.includes("subgroup headlines"))).toEqual([]);
    expect(report.blindMax).toBeLessThanOrEqual(0.3);
    for (const attack of report.attacks) {
      expect(attack.subgroupHeadlines).toBeLessThanOrEqual(2);
    }
    const round4 = report.attacks.find((attack) => attack.name === "round4");
    expect(round4?.headline.hits).toBe(7);
    expect(round4?.comparison.hits).toBe(9);
    expect(round4?.limitation.hits).toBe(9);
    expect(round4?.subgroupHeadlines).toBe(2);
    expect(round4?.subgroupNumbers.hits).toBe(2);
    expect(round4?.subgroupNumbers.trials).toBe(5);
    expect(round4?.subgroupNumbers.expected).toBe(2.5);
    expect(report.errors).toEqual([]);
  });

  it("exits the gate only when a matched subgroup headline goes past 2/4", () => {
    const leaked = CASES.map((item) => (item.id === "a3-trains" ? { ...item, answerKey: { ...item.answerKey, headline: 2 as const } } : item));
    const report = validateLibrary(leaked, MANIFEST);
    expect(report.errors.some((line) => line.includes("subgroup headlines 3/4"))).toBe(true);
  });

  it("matches the JSON written beside the manifest", () => {
    const raw = readFileSync(join(import.meta.dirname, "..", "manifest.json"), "utf8");
    expect(JSON.parse(raw)).toEqual(MANIFEST);
    for (const item of CASES) {
      const file = readFileSync(join(import.meta.dirname, "..", "cases", `${item.id}.json`), "utf8");
      expect(JSON.parse(file)).toEqual(item);
    }
  });

  it("fails closed on a bad count, key, label, and level id", () => {
    for (const how of ["count", "key", "label", "level"] as const) {
      const broken = CASES.map((item) => (item.id === "t1-hospitals" ? corrupt(item, how) : item));
      expect(validateLibrary(broken, MANIFEST).errors.length).toBeGreaterThan(0);
    }
  });

  it("fails closed on an authored option list and a wrong solution distance", () => {
    const withOptions = structuredClone(CASES);
    const first = withOptions[0];
    if (!first) throw new Error("missing");
    Object.assign(first, { headlineOptions: ["leak"] });
    expect(validateLibrary(withOptions, MANIFEST).errors.length).toBeGreaterThan(0);
    const withDistance = CASES.map((item) => (item.id === "main-coaching" ? { ...item, min_swaps: 99 } : item));
    expect(validateLibrary(withDistance, MANIFEST).errors.length).toBeGreaterThan(0);
  });

  it("fails closed when a test case is also placed in the game", () => {
    const manifest = structuredClone(MANIFEST);
    const first = manifest.game.levels[0]?.puzzles[0];
    if (!first) throw new Error("manifest");
    first.case_ids = ["a1-airlines"];
    expect(validateLibrary(CASES, manifest).errors.length).toBeGreaterThan(0);
  });
});
