// UI fixes from sim/results/personas.md (kiro, builder): F-01, F-03, F-04, F-05, F-07, F-08, F-10, F-12, F-13, F-14.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { countLabel, plural, sameCells } from "../src/fraction";
import { allPrivateCases } from "../src/mock/catalog";
import { headlineLabel, LIMITATIONS } from "../src/options";
import { gameQuestions } from "../src/ui/gameQuestions";
import { createMockWorld } from "../src/mock/world";
import { PUZZLES } from "../src/unlock";
import type { Cells, Correction, PublicCaseView } from "../src/types";
import { CorrectionView } from "../src/ui/CorrectionView";
import { Desk } from "../src/ui/Desk";
import { MapView, puzzleTitle } from "../src/ui/MapView";
import { CodeForm, ConsentForm, CopyButton, DemoIntro, ParticipantCodeNotice, ResumeNotice } from "../src/ui/panels";
import { filledMarks, marks, MARK_TOTAL } from "../src/ui/marks";
import { deadlineText, stepLabel } from "../src/ui/progress";
import { EMPTY_DRAFT } from "../src/ui/draft";

const noop = () => undefined;
const consent = (studyOpen: boolean) => renderToStaticMarkup(createElement(ConsentForm, { inviteHint: null, notice: null, studyOpen, onAccept: noop, onDecline: noop, onBack: noop }));
const codeInput = (html: string) => (html.match(/<input[^>]*>/g) ?? []).find((t) => t.includes('name="code"')) ?? "";

describe("F-01 open study link", () => {
  it("closed study: the code is required and there is no hint", () => {
    const html = consent(false);
    expect(codeInput(html)).toMatch(/\brequired\b/);
    expect(html).not.toContain("Leave blank to get an anonymous code");
  });
  it("open study: the code is optional with the hint, consent stays required", () => {
    const html = consent(true);
    expect(codeInput(html)).not.toMatch(/\brequired\b/);
    expect(html).toContain("Leave blank to get an anonymous code");
    const agree = (html.match(/<input[^>]*>/g) ?? []).find((t) => t.includes('name="agree"')) ?? "";
    expect(agree).toMatch(/\brequired\b/);
  });
  it("the issued code is shown with a Copy button and a continue button", () => {
    const html = renderToStaticMarkup(createElement(ParticipantCodeNotice, { code: "anon-ABC123", onContinue: noop }));
    expect(html).toContain("anon-ABC123");
    expect(html).toContain(">Copy<");
    expect(html).toContain("start the pre-test");
  });
  it("health with study_open is read by the client contract; mock reports false", async () => {
    const world = createMockWorld();
    const h = await world.client.health();
    expect(h.ok).toBe(true);
    expect(h.study_open).toBe(false);
  });
});

describe("F-03 deadline text", () => {
  it("shows local time and minutes left, never an ISO string", () => {
    const end = Date.parse("2026-12-19T11:12:27.031Z");
    const text = deadlineText("2026-12-19T11:12:27.031Z", end - 9 * 60_000 + 5_000);
    expect(text).toMatch(/^About 9 minutes left \(ends .+\)\. Reopening does not add time\.$/);
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}T|Z\b/);
    expect(deadlineText("2026-12-19T11:12:27.031Z", end - 30_000)).toContain("About 1 minute left");
    expect(deadlineText("2026-12-19T11:12:27.031Z", end + 1)).toBe("Main practice time is up.");
    expect(deadlineText("junk", 0)).toBe("");
  });
});

describe("F-04 proportional marks", () => {
  it("30/40 and 26/40 render visibly different mark strings with the legend shapes", () => {
    const a = marks({ passes: 30, size: 40 }, "diamond");
    const b = marks({ passes: 26, size: 40 }, "diamond");
    expect(a).not.toBe(b);
    expect(filledMarks({ passes: 30, size: 40 })).toBe(15);
    expect(filledMarks({ passes: 26, size: 40 })).toBe(13);
    expect(a).toContain("\u25C6");
    expect(a).toContain("\u25C7");
    expect(marks({ passes: 7, size: 10 }, "square")).toContain("\u25A0");
    expect(marks({ passes: 7, size: 10 }, "square")).not.toContain("\u25C6");
    expect(a.replace(/ diamond$/, "").length).toBe(MARK_TOTAL);
  });
  it("never rounds a partial group to all or none, and handles empty cells", () => {
    expect(filledMarks({ passes: 1, size: 80 })).toBe(1);
    expect(filledMarks({ passes: 79, size: 80 })).toBe(MARK_TOTAL - 1);
    expect(filledMarks({ passes: 0, size: 5 })).toBe(0);
    expect(filledMarks({ passes: 5, size: 5 })).toBe(MARK_TOTAL);
    expect(filledMarks({ passes: 0, size: 0 })).toBe(0);
  });
  it("the desk shows the proportional marks for each program cell", async () => {
    const world = createMockWorld();
    await world.client.createGameSession({ action: "demo" });
    const run = await world.client.startRun({ puzzle_id: "L2-1", request_id: "m1" });
    const html = renderToStaticMarkup(createElement(Desk, deskProps(run.case)));
    expect(html).toContain("\u25A0");
    expect(html).toContain("\u25C6");
    expect(html).not.toContain("\u25CF"); // old circles
    expect(html).not.toMatch(/\bdisplay\b(?!:)/); // F-10: no "display" wording in the table
  });
});

function deskProps(view: PublicCaseView) {
  return {
    view, cells: view.table, showGroups: !view.breakdownStartsClosed, selection: { kind: "idle" as const }, busy: false, locked: false,
    error: null, status: null, hint: null, goalRevealed: false, goalMet: false, deadline: null, workedStep: null,
    onWorkedStep: noop, onSelect: noop, onClear: noop, onUndo: noop, onRedo: noop, onReset: noop, onHint: noop, onBreakdown: noop,
    draft: EMPTY_DRAFT, onDraft: noop, onSubmit: noop, correction: null, corrections: null, stars: null, showStars: false,
  };
}

describe("F-05 correction view", () => {
  const original: Cells = { A: { x: { passes: 7, size: 10 }, y: { passes: 26, size: 40 } }, B: { x: { passes: 30, size: 40 }, y: { passes: 7, size: 10 } } };
  // same numbers, keys inserted in the other order
  const reordered: Cells = { B: { y: { passes: 7, size: 10 }, x: { passes: 30, size: 40 } }, A: { y: { passes: 26, size: 40 }, x: { passes: 7, size: 10 } } };
  const item = (submitted: Cells, explanation: string): Correction => ({ case_id: "c", original, submitted, headlines: ["h1", "h2"], explanation });
  const levels = () => [{ id: "x", label: "Weak" }, { id: "y", label: "Strong" }];

  it("sameCells compares by program and level id, not by key order", () => {
    expect(sameCells(original, reordered)).toBe(true);
    expect(sameCells(original, { ...reordered, A: { ...reordered.A, x: { passes: 8, size: 10 } } })).toBe(false);
    expect(sameCells(original, { A: { x: original.A.x! }, B: original.B })).toBe(false); // a missing level is a difference
    expect(sameCells(original, { A: { ...original.A, "__proto__": { passes: 1, size: 1 } }, B: original.B })).toBe(true);
  });
  it("an unchanged table (different key order) renders one table, not two", () => {
    const html = renderToStaticMarkup(createElement(CorrectionView, { items: [item(reordered, "why")], levelsFor: levels }));
    expect((html.match(/<table/g) ?? []).length).toBe(1);
    expect(html).toContain("Filed counts");
    expect(html).not.toContain("Starting counts");
  });
  it("keeps the filed groups for earlier stories when only the last story has row labels", () => {
    const earlier = { A: { cold: { passes: 2, size: 5 } }, B: { cold: { passes: 3, size: 5 } } };
    const html = renderToStaticMarkup(createElement(CorrectionView, {
      items: [{ ...item(earlier, ""), case_id: "first", original: earlier }, item(original, "")],
      levelsFor: id => id === "first" ? [] : levels(),
    }));
    expect(html).toContain("cold</th>");
    expect(html).toContain("2/5 (40.0%)");
    expect(html).toContain("Weak</th>");
    expect(html).not.toContain("—");
  });
  it("a changed table renders both, and a blank explanation renders no empty paragraph", () => {
    const changed: Cells = { ...reordered, A: { x: { passes: 8, size: 10 }, y: { passes: 25, size: 40 } } };
    const html = renderToStaticMarkup(createElement(CorrectionView, { items: [item(changed, "   ")], levelsFor: levels }));
    expect((html.match(/<table/g) ?? []).length).toBe(2);
    expect(html).not.toContain("<p></p>");
    expect(html).not.toMatch(/<p>\s*<\/p>/);
    const withText = renderToStaticMarkup(createElement(CorrectionView, { items: [item(changed, "Composition effect.")], levelsFor: levels }));
    expect(withText).toContain("<p>Composition effect.</p>");
  });
});

describe("F-07, F-08, F-10, F-12, F-13, F-14", () => {
  it("F-07 step labels", () => {
    expect(stepLabel("pre", 2, 3)).toBe("Pre-test, 2 of 3");
    expect(stepLabel("post", 3, 3)).toBe("Post-test, 3 of 3");
    expect(stepLabel("delayed", 1, 3)).toBe("Delayed form, 1 of 3");
    expect(stepLabel("practice", 1, 4)).toBe("Main practice");
    expect(stepLabel("practice", 3, 4)).toBe("Follow-up story, 2 of 3");
  });
  it("F-12 singular failure and pass", () => {
    expect(plural(1, "failure", "failures")).toBe("1 failure");
    expect(plural(0, "failure", "failures")).toBe("0 failures");
    expect(countLabel({ passes: 39, size: 40 })).toBe("39 passes out of 40 (1 failure)");
    expect(countLabel({ passes: 1, size: 40 })).toBe("1 pass out of 40 (39 failures)");
  });
  it("F-08 hint button wording and star note on a build desk", async () => {
    const world = createMockWorld();
    await world.client.createGameSession({ action: "demo" });
    const run = await world.client.startRun({ puzzle_id: "L2-1", request_id: "h1" });
    const html = renderToStaticMarkup(createElement(Desk, { ...deskProps({ ...run.case, hintsEnabled: true }), showStars: true }));
    expect(html).toContain("Show a hint");
    expect(html).not.toContain("Ask a question");
    expect(html).toContain("skips the On your own star");
    const preview = renderToStaticMarkup(createElement(Desk, deskProps({ ...run.case, hintsEnabled: true })));
    expect(preview).toContain("Show a hint");
    expect(preview).not.toContain("On your own star");
    expect(renderToStaticMarkup(createElement(Desk, deskProps({ ...run.case, hintsEnabled: false })))).not.toContain("Show a hint");
  });
  it("F-13 map headings and the multi-story final puzzle title", () => {
    expect(puzzleTitle("L5", "Tech Consumer Weekly")).toBe("Final test: 3 new stories, no hints");
    expect(puzzleTitle("L1-1", "Hospitals")).toBe("Which hospital had a higher survival rate?");
    const map = { content_version: "v", progress_source: "server" as const, levels: [
      { level_id: "L1", name: "Spot it", puzzles: [{ puzzle_id: "L1-1", title: "Hospitals", locked: false, complete: false, stars: null, active: false }] },
      { level_id: "5", name: "Front page", puzzles: [{ puzzle_id: "L5", title: "Tech Consumer Weekly", locked: true, complete: false, stars: null, active: false }] },
    ] };
    const html = renderToStaticMarkup(createElement(MapView, { map, onOpen: noop, onExit: noop }));
    expect(html).toContain("Level 1: Spot it");
    expect(html).not.toMatch(/Level L1/);
    expect(html).toContain("Level 5: Front page");
    expect(html).toContain("Final test: 3 new stories, no hints");
    expect(PUZZLES.find((p) => p.puzzle_id === "L5")!.case_ids.length).toBe(3);
  });
  it("F-14 copy buttons and Back buttons", () => {
    expect(renderToStaticMarkup(createElement(CopyButton, { text: "x" }))).toContain(">Copy<");
    expect(renderToStaticMarkup(createElement(ResumeNotice, { code: "abc", onHide: noop }))).toContain(">Copy<");
    expect(renderToStaticMarkup(createElement(CodeForm, { error: null, onStart: noop, onResume: noop, onBack: noop }))).toContain(">Back<");
    expect(renderToStaticMarkup(createElement(DemoIntro, { onBegin: noop, onBack: noop }))).toContain(">Back<");
    expect(consent(false)).toContain(">Back<");
  });
});

it("explains the hospital comparison and row in Level 1 without changing study wording", async () => {
  const world = createMockWorld();
  await world.client.createGameSession({ action: "demo" });
  const run = await world.client.startRun({ puzzle_id: "L1-1", request_id: "simple" });
  const props = deskProps(run.case);
  const game = renderToStaticMarkup(createElement(Desk, { ...props, game: true }));
  expect(game).toContain("All patients together");
  expect(game).toContain("Mild patients separately from severe patients");
  expect(game).toContain("number after the slash");
  expect(game).not.toContain("Which row are you citing?");
  expect(game).not.toContain("pooled result");
  const study = renderToStaticMarkup(createElement(Desk, { ...props, game: false }));
  expect(study).toContain(run.case.commit.question);
  expect(study).not.toContain("number after the slash");
});

describe("learner wording across the whole catalog", () => {
  it("covers every public story and keeps private stories out of the game bundle", () => {
    expect(Object.keys(gameQuestions).sort()).toEqual(PUZZLES.flatMap(p => p.case_ids).sort());
    expect(allPrivateCases()).toHaveLength(24);
  });

  for (const c of allPrivateCases()) {
    it(`renders all four choices for ${c.id} without disclosing a result`, () => {
      const view: PublicCaseView = {
        id: c.id, kind: c.kind, hypothetical: true,
        story: { outlet: c.outlet, draftHeadline: c.draftHeadline, context: c.context },
        programs: { A: c.programA, B: c.programB }, levels: c.levels, table: c.start,
        start: c.start, controlEnd: null, objective: c.objective,
        commit: {
          question: c.question, metric: c.metric, metricKind: c.metricKind, claimToEvaluate: c.claim,
          rows: [...c.levels, { id: "overall", label: "Combined" }],
          headlineOptions: ([3, 1, 2, 0] as const).map(i => ({ token: "h"+i, label: headlineLabel(i, c.metric) })),
          evidenceOptions: LIMITATIONS.map((label, i) => ({ token: "e"+i, label })).reverse(),
        },
        last_seq: 0, interactive: c.kind === "build", hintsEnabled: false, breakdownStartsClosed: c.kind !== "build",
      };
      const html = renderToStaticMarkup(createElement(Desk, { ...deskProps(view), game: c.kind !== "test" }));
      expect(html).not.toMatch(/Which row are you citing|Which consideration|pooled result|data-correction|data-goal-revealed="yes"|\? Cite /);
      expect(html).toContain('class="question"');
      expect(html).toContain('id="row"');
      for (const [name, count] of Object.entries({ comparison: 2, row: c.levels.length + 1, headline: 4, limitation: 4 })) {
        const labels = [...html.matchAll(/<label>(.*?)<\/label>/g)]
          .filter(m => m[1]!.includes('name="' + name + '"'))
          .map(m => m[1]!.replace(/<[^>]*>/g, "").trim());
        expect(new Set(labels).size).toBe(count);
        expect(labels.join(" ")).not.toMatch(/[0-9%]/);
      }
      if (view.kind === "build") {
        expect(html).toContain("Ties don’t count");
        expect(html).toContain(gameQuestions[c.id]!.nouns.pass);
        expect(html).toContain(gameQuestions[c.id]!.nouns.fail);
      } else expect(html).toContain('data-groups="closed"');
    });
  }
});
