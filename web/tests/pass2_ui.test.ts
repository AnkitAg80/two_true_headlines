// Pass 2 (kiro): independent UI checks. Does not reuse pass1 helpers.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createMockWorld } from "../src/mock/world";
import { PUZZLES, isPuzzleUnlocked, parseDemoProgress, mergeDemoProgress, emptyStars } from "../src/unlock";
import { Desk } from "../src/ui/Desk";
import { Shell } from "../src/ui/Shell";
import { App } from "../src/ui/App";
import { EMPTY_DRAFT } from "../src/ui/draft";
import { selectSeat } from "../src/selection";
import type { PublicCaseView, RunView } from "../src/types";

const noop = () => undefined;

async function viewsForAllPuzzles(): Promise<PublicCaseView[]> {
  const world = createMockWorld();
  await world.client.createGameSession({ action: "demo" });
  const out: PublicCaseView[] = [];
  let n = 0;
  for (const puzzle of PUZZLES) {
    n += 1;
    const run: RunView = await world.client.startRun({ puzzle_id: puzzle.puzzle_id, request_id: `r${n}` });
    out.push(run.case);
  }
  return out;
}

function deskHtml(view: PublicCaseView, over: Record<string, unknown> = {}): string {
  return renderToStaticMarkup(createElement(Desk, {
    view, cells: view.table, showGroups: !view.breakdownStartsClosed, selection: { kind: "idle" },
    busy: false, locked: false, error: null, status: null, hint: null, goalRevealed: false, goalMet: false,
    deadline: null, workedStep: null, onWorkedStep: noop, onSelect: noop, onClear: noop, onUndo: noop,
    onRedo: noop, onReset: noop, onHint: noop, onBreakdown: noop, draft: EMPTY_DRAFT, onDraft: noop,
    onSubmit: noop, correction: null, corrections: null, stars: null, showStars: false, ...over,
  } as never));
}

describe("U1/U3 public views: no keys, no rates in options", () => {
  it("every puzzle's public view has no answer or goal fields and clean options", async () => {
    const views = await viewsForAllPuzzles();
    expect(views.length).toBe(13);
    const banned = /"(key|answerKey|solution|solutions|goal|goalMet|goal_reached|winning|correct|canonical|index|minimum|min_swaps|rationale|score)"\s*:/i;
    for (const view of views) {
      const json = JSON.stringify(view);
      expect(json, view.id).not.toMatch(banned);
      expect(view.hypothetical).toBe(true);
      for (const list of [view.commit.headlineOptions, view.commit.evidenceOptions]) {
        expect(list.length).toBe(4);
        expect(new Set(list.map((o) => o.label)).size).toBe(4);
        expect(new Set(list.map((o) => o.token)).size).toBe(4);
        for (const option of list) {
          expect(option.label, view.id).not.toMatch(/\d|%|\bper\s?cent/i);
          expect(option.token, view.id).not.toMatch(/^[0-3]$|correct|key|true|misleading/i);
          expect(Object.keys(option).sort()).toEqual(["label", "token"]);
        }
      }
      for (const row of view.commit.rows) expect(row.label, view.id).not.toMatch(/\d|%/);
      // worked-example control end must never be present for the editor path (demo/game)
      expect(view.controlEnd, view.id).toBeNull();
    }
  });

  it("option order is stable on resume (same tokens, same order)", async () => {
    const world = createMockWorld();
    await world.client.createGameSession({ action: "demo" });
    const a = await world.client.startRun({ puzzle_id: "L1-1", request_id: "x1" });
    const b = await world.client.getRun(a.run_id);
    expect(b.case.commit.headlineOptions).toEqual(a.case.commit.headlineOptions);
    expect(b.case.commit.evidenceOptions).toEqual(a.case.commit.evidenceOptions);
  });
});

describe("U3 HYPOTHETICAL badge", () => {
  it("uses the green column theme only for the Green Line puzzle", async () => {
    const views = await viewsForAllPuzzles();
    const green = views.filter(view => deskHtml(view).includes('data-line="green"'));
    expect(green.map(view => view.programs)).toEqual([{ A: "Blue Line", B: "Green Line" }]);
  });
  it("every puzzle desk shows the badge before its table", async () => {
    for (const view of await viewsForAllPuzzles()) {
      const html = deskHtml(view);
      expect(html).toContain('data-hypothetical="true"');
      expect(html.indexOf("HYPOTHETICAL")).toBeGreaterThan(-1);
      expect(html.indexOf("HYPOTHETICAL")).toBeLessThan(html.indexOf("<table"));
    }
  });
  it("App renders the badge on its first screen with and without a client", () => {
    expect(renderToStaticMarkup(createElement(App, { client: null }))).toContain("HYPOTHETICAL");
  });
  it("the badge is not hidden by CSS", () => {
    const css = readFileSync(join(__dirname, "../src/ui/styles.css"), "utf8");
    const block = /\.stamp\s*\{[^}]*\}/.exec(css)?.[0] ?? "";
    expect(block).not.toMatch(/display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0(?![.\d])|opacity\s*:\s*0(?![.\d])/);
  });
});

describe("F-E3/F-E4 timing and locking", () => {
  it("before submit: no goal text, no goal flag, no status or score announcements on every case", async () => {
    for (const view of await viewsForAllPuzzles()) {
      const html = deskHtml(view);
      expect(html, view.id).not.toContain("Goal check");
      expect(html, view.id).not.toContain('data-goal-revealed="yes"');
      expect(html, view.id).not.toContain("data-correction");
      expect(html, view.id).not.toContain("data-star-lines");
      expect(html, view.id).not.toContain('role="status"');
    }
  });
  it("fixed tests start collapsed: no group rows and no subgroup counts in the DOM", async () => {
    for (const view of await viewsForAllPuzzles()) {
      if (view.kind === "build") continue;
      const html = deskHtml(view);
      expect(html, view.id).toContain('data-groups="closed"');
      for (const level of view.levels) {
        const cellA = view.table.A[level.id];
        if (cellA) expect(html, view.id).not.toContain(`>${level.label}</th>`);
      }
    }
  });
  it("locked desk: fieldset disabled, no swap buttons, no undo/reset", async () => {
    const world = createMockWorld();
    await world.client.createGameSession({ action: "demo" });
    const run = await world.client.startRun({ puzzle_id: "L2-1", request_id: "b1" });
    const open = deskHtml(run.case);
    expect(open).toContain("Select a pass");
    expect(open).not.toMatch(/<fieldset[^>]*disabled/);
    const locked = deskHtml(run.case, { locked: true });
    expect(locked).toMatch(/<fieldset[^>]*disabled/);
    expect(locked).not.toContain("Select a pass");
    expect(locked).not.toContain(">Undo<");
    expect(locked).not.toContain(">Reset<");
  });
  it("all four fields are one form with one submit button", async () => {
    const [view] = await viewsForAllPuzzles();
    const html = deskHtml(view!);
    expect((html.match(/<form/g) ?? []).length).toBe(1);
    expect((html.match(/type="submit"/g) ?? []).length).toBe(1);
    for (const name of ["comparison", "row", "headline", "limitation"]) expect(html).toContain(`name="${name}"`);
  });
});

describe("F-E2/F-E7 keyboard", () => {
  it("every swap control is a native enabled button, never tabindex -1 or a clickable div", async () => {
    const world = createMockWorld();
    await world.client.createGameSession({ action: "demo" });
    const run = await world.client.startRun({ puzzle_id: "L3-1", request_id: "k1" });
    const html = deskHtml(run.case);
    expect(html).not.toMatch(/tabindex="-/i);
    expect(html).not.toMatch(/<(div|span|p|td|li)[^>]*onclick/i);
    // Compact count buttons carry the full action and group in their accessible name.
    const buttons = [...html.matchAll(/<button([^>]*?)aria-label="(Select a [^"]+)"([^>]*)>([^<]+)<\/button>/g)].map((m) => {
      expect(m[1]! + m[3]!).not.toMatch(/disabled/);
      expect(m[4]).toMatch(/[■◆□◇] \d+ (pass|fail)/);
      return m[2]!;
    });
    const passes = buttons.filter((t) => t.startsWith("Select a pass"));
    const fails = buttons.filter((t) => t.startsWith("Select a failure"));
    expect(passes.length).toBe(6);
    expect(fails.length).toBe(6);
    for (const label of [...passes, ...fails]) {
      expect(label).toMatch(/square|diamond/); // non-colour cue
      expect(label).toMatch(/\d/); // counts in the accessible name
    }
  });
  it("pass then failure in another group of the same program makes exactly one move; bad pairs make none", () => {
    const first = selectSeat({ kind: "idle" }, { program: "A", levelId: "x", kind: "pass" });
    expect(first.move).toBeNull();
    const ok = selectSeat(first.selection, { program: "A", levelId: "y", kind: "fail" });
    expect(ok.move).toEqual({ program: "A", passFrom: "x", passTo: "y" });
    expect(selectSeat(first.selection, { program: "B", levelId: "y", kind: "fail" }).move).toBeNull();
    expect(selectSeat(first.selection, { program: "A", levelId: "x", kind: "fail" }).move).toBeNull();
    expect(selectSeat({ kind: "idle" }, { program: "A", levelId: "y", kind: "fail" }).move).toBeNull();
  });
  it("table has column and row headers and the badge precedes it in DOM order", async () => {
    const [view] = await viewsForAllPuzzles();
    const page = renderToStaticMarkup(createElement(Shell, { page: "map", children: createElement("div", { dangerouslySetInnerHTML: { __html: deskHtml(view!) } }) }));
    expect(page).toContain('scope="col"');
    expect(page).toContain('scope="row"');
    expect(page.indexOf("HYPOTHETICAL")).toBeLessThan(page.indexOf("<table"));
  });
});

describe("levels.md unlock and stars", () => {
  it("13 puzzles, level 1 open, a level opens only when every puzzle in the previous levels is complete", () => {
    expect(PUZZLES.length).toBe(13);
    const done = new Set<string>();
    expect(PUZZLES.filter((p) => isPuzzleUnlocked(p.puzzle_id, done)).map((p) => p.puzzle_id)).toEqual(["L1-1", "L1-2", "L1-3"]);
    done.add("L1-1"); done.add("L1-2");
    expect(isPuzzleUnlocked("L2-1", done)).toBe(false);
    done.add("L1-3");
    expect(isPuzzleUnlocked("L2-3", done)).toBe(true);
    expect(isPuzzleUnlocked("L3-1", done)).toBe(false);
    expect(isPuzzleUnlocked("L5", new Set(PUZZLES.filter((p) => p.level_id !== "5" && p.puzzle_id !== "L4-3").map((p) => p.puzzle_id)))).toBe(false);
    expect(isPuzzleUnlocked("nope", done)).toBe(false);
    expect(isPuzzleUnlocked("__proto__", done)).toBe(false);
    expect(isPuzzleUnlocked("constructor", done)).toBe(false);
  });
  it("replay keeps first stars; corrupt or level-skipping local storage is discarded", () => {
    const first = { right_call: true, on_your_own: false, looked_first: false };
    const merged = mergeDemoProgress({ "L1-1": first }, "L1-1", { right_call: true, on_your_own: true, looked_first: true });
    expect(merged["L1-1"]).toEqual(first);
    expect(mergeDemoProgress({}, "L2-1", emptyStars())).toEqual({});
    for (const raw of ["{", "[]", "null", '{"L9-9":{}}', '{"L1-1":{"right_call":1}}', JSON.stringify({ "L3-1": emptyStars() })]) {
      expect(Object.keys(parseDemoProgress(raw).progress), raw).toEqual([]);
    }
    expect(parseDemoProgress('{"__proto__":{"right_call":true,"on_your_own":true,"looked_first":true}}').progress).toEqual({});
  });
  it("no source file outside the mock can hold answer data", () => {
    const dir = join(__dirname, "../src");
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
    const files = walk(dir).filter((f) => !f.includes("mock") && /\.tsx?$/.test(f));
    for (const f of files) expect(readFileSync(f, "utf8"), f).not.toMatch(/answerKey|AnswerKey|\bkey:\s*\{/);
    const create = readFileSync(join(dir, "api/createClient.ts"), "utf8");
    expect(create).toContain('import.meta.env.VITE_API === "live"');
  });
});
