import { useEffect, useRef, useState } from "react";
import { countLabel, displayPercent, overall, plural } from "../fraction";
import { COMPARISON_CHOICES } from "../options";
import { selectionOnKey, type Seat, type Selection } from "../selection";
import type { Cell, Cells, Correction, PublicCaseView, Stars } from "../types";
import { starCount, starLines } from "../unlock";
import { EDITOR_HELP, WORKED_STEPS } from "./copy";
import { CorrectionView } from "./CorrectionView";
import type { Draft } from "./draft";
import { gameQuestions, plainHeadline, plainHint, plainReason, studyPrompts } from "./gameQuestions";
import { Icon } from "./Icon";
import { marks } from "./marks";
import { deadlineText } from "./progress";

function DeadlineNote({ deadline }: { deadline: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const text = deadlineText(deadline, now);
  return text ? <p role="timer">{text}</p> : null;
}

export function Desk({
  view,
  cells,
  showGroups,
  selection,
  busy,
  locked,
  error,
  status,
  hint,
  goalRevealed,
  goalMet,
  deadline,
  workedStep,
  onWorkedStep,
  onSelect,
  onClear,
  onUndo,
  onRedo,
  onReset,
  onHint,
  onBreakdown,
  draft,
  onDraft,
  onSubmit,
  correction,
  corrections,
  stars,
  showStars,
  game,
}: {
  view: PublicCaseView;
  cells: Cells;
  showGroups: boolean;
  selection: Selection;
  busy: boolean;
  locked: boolean;
  error: string | null;
  status: string | null;
  hint: string | null;
  goalRevealed: boolean;
  goalMet: boolean;
  deadline: string | null;
  workedStep: 1 | 2 | 3 | null;
  onWorkedStep: (step: 1 | 2 | 3) => void;
  onSelect: (seat: Seat) => void;
  onClear: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onReset: () => void;
  onHint: () => void;
  onBreakdown: () => void;
  draft: Draft;
  onDraft: (draft: Draft) => void;
  onSubmit: () => void;
  correction: Correction | null;
  corrections: Correction[] | null;
  stars: Stars | null;
  showStars: boolean;
  game?: boolean;
}) {
  // Worked example: step 1 shows the starting table, steps 2-3 the validated end table.
  // (The server's state for this arm is controlEnd, so `cells` cannot be used for step 1.)
  const shown =
    workedStep === 1 && view.start ? view.start
    : workedStep !== null && workedStep > 1 && view.controlEnd ? view.controlEnd
    : cells;
  const story = game ? gameQuestions[view.id] : undefined;
  const prompts = story ?? (view.kind === "test" ? studyPrompts(view.commit.question) : view.commit);
  const interactive = view.interactive && workedStep === null && !locked;
  const aTotal = overall(shown, "A");
  const bTotal = overall(shown, "B");
  const receipt = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (locked || goalRevealed) receipt.current?.focus();
  }, [locked, goalRevealed]);

  const nouns = story?.nouns ?? view.story.outcomeNouns ?? (view.commit.metric.includes("pass rate")
    ? { pass: "passed", fail: "did not pass" }
    : undefined);
  const action = story?.nouns ?? { pass: "pass", fail: "fail" };
  const groups = view.levels.map(level => level.label).join(", ");
  function rate(cell: Cell) {
    return (
      <div className="rate">
        <strong key={cell.passes}>{displayPercent(cell.passes, cell.size)}</strong>
        <span>{cell.passes}/{cell.size} {nouns?.pass}</span>
      </div>
    );
  }

  return (
    <div className="desk" onKeyDown={(event) => {
      if (selectionOnKey(event.key) === "clear") onClear();
    }}>
      <header className="story">
        <p className="kicker">{view.story.outlet} · Draft</p>
        <h2>{story?.title ?? view.story.draftHeadline}</h2>
        <p>{story?.guide ?? view.story.context}</p>
        {deadline && <DeadlineNote deadline={deadline} />}
      </header>
      <div className="workspace">
        <section className="evidence stack" aria-label="Story data">
          {view.kind === "build" && (
            <section className="objective" data-goal-revealed={goalRevealed ? "yes" : "no"} aria-label="Desk objective">
              <h3>Your assignment</h3>
              <p>{story && workedStep === null
                ? <>Swap results until <strong>{view.programs.A}</strong> has a higher percentage than <strong>{view.programs.B}</strong> in every group ({groups}). Ties don’t count. B will stay ahead in the Combined row.</>
                : workedStep !== null ? "Compare the starting table with the finished one. What changed in each row? What stayed the same?" : view.objective}</p>
              {goalRevealed && !locked && (
                <div ref={receipt} tabIndex={-1} role="status">
                  {story ? <><strong>Try another swap.</strong> Check each group from left to right. A must be higher than B in every group. You can keep your answers while you adjust the table.</> : <><strong>Goal check: the filed table does not meet the objective yet.</strong> {status}</>}
                </div>
              )}
            </section>
          )}
          {workedStep !== null ? (
            <div className="worked stack">
              <p>{WORKED_STEPS[workedStep - 1]}</p>
              <div className="row">
                {([1, 2, 3] as const).map((step) => (
                  <button key={step} type="button" aria-pressed={workedStep === step} onClick={() => onWorkedStep(step)}>
                    Step {step}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {interactive && (
            <p aria-live="polite" className="instruction">
              {selection.kind === "pass"
                ? <>Now choose “{action.fail}” in a different row under <strong>{view.programs[selection.program]}</strong>. Select the first button again to cancel.</>
                : story ? <>Choose “{action.pass}” in one row, then “{action.fail}” in another row of the same column. Each swap moves one result each way. Watch the percentages, then answer the questions.</> : EDITOR_HELP}
              {!story && view.story.outcomeNouns && view.story.outcomeNouns.pass !== "passed" && (
                <> Here, pass means “{view.story.outcomeNouns.pass}” and fail means “{view.story.outcomeNouns.fail}”.</>
              )}
            </p>
          )}
          <table data-groups={showGroups ? "open" : "closed"}>
            <caption className="sr-only">{view.story.outlet}. Program A is {view.programs.A}. Program B is {view.programs.B}.</caption>
            <thead>
              <tr>
                <th scope="col">Group</th>
                <th scope="col">■ {view.programs.A.replace(/ arm$/, " group")} <small>(A)</small></th>
                <th scope="col">◆ {view.programs.B.replace(/ arm$/, " group")} <small>(B)</small></th>
              </tr>
            </thead>
            <tbody>
              {showGroups && view.levels.map((level) => (
                <tr key={level.id}>
                  <th scope="row">{level.label}</th>
                  {(["A", "B"] as const).map((program) => {
                    const cell = shown[program][level.id];
                    if (!cell) return <td key={program}>—</td>;
                    const shape = program === "A" ? "square" : "diamond";
                    const pressed = selection.kind === "pass" && selection.program === program && selection.levelId === level.id;
                    const target = selection.kind === "pass" && selection.program === program && !pressed;
                    const failed = cell.size - cell.passes;
                    const label = `${view.programs[program]}, ${level.label}, ${shape}`;
                    return (
                      <td key={program}>
                        {rate(cell)}
                        {interactive ? (
                          <>
                            <div className="marks" aria-hidden="true">
                              <span key={cell.passes}>{marks(cell, shape).split(" ")[0]}</span>
                            </div>
                            <div className={action.fail.length > 7 || action.pass.length > 7 ? "tokens long" : "tokens"}>
                              <button type="button" disabled={busy || cell.passes <= 0} aria-pressed={pressed}
                                aria-label={`Select ${story ? action.pass : "a pass"}, ${label}, ${cell.passes} of ${cell.size}`}
                                onClick={() => pressed ? onClear() : onSelect({ program, levelId: level.id, kind: "pass" })}>
                                {program === "A" ? "■" : "◆"} {cell.passes} {action.pass}
                              </button>
                              <button type="button" disabled={busy || !failed} className={target ? "target" : ""}
                                aria-label={`Select ${story ? action.fail : "a failure"}, ${label}, ${story ? failed : plural(failed, "failure", "failures")}`}
                                onClick={() => onSelect({ program, levelId: level.id, kind: "fail" })}>
                                {program === "A" ? "□" : "◇"} {failed} {action.fail}
                              </button>
                            </div>
                          </>
                        ) : nouns && <small>{cell.size - cell.passes} {nouns.fail}</small>}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr data-locked="yes">
                <th scope="row">Combined <small><Icon name="lock" /> Locked</small></th>
                <td>{rate(aTotal)}</td>
                <td>{rate(bTotal)}</td>
              </tr>
            </tbody>
          </table>
          {interactive && showGroups ? (
            <p aria-live="polite" className="sr-only">
              {view.levels.map((level) => {
                const a = shown.A[level.id];
                const b = shown.B[level.id];
                return `${level.label}: ${view.programs.A} ${a ? countLabel(a, nouns) : "—"}, ${view.programs.B} ${b ? countLabel(b, nouns) : "—"}.`;
              }).join(" ")}
            </p>
          ) : null}
          {view.breakdownStartsClosed ? (
            <button type="button" onClick={onBreakdown} className="breakdown" disabled={showGroups || locked || busy}>
              {showGroups ? "Group breakdown open" : "Open group breakdown"}
            </button>
          ) : null}

          {interactive && (
            <div className="row tools">
              <button type="button" onClick={onUndo} disabled={busy}>Undo</button>
              <button type="button" onClick={onRedo} disabled={busy}>Redo</button>
              <button type="button" onClick={onReset} disabled={busy}>Reset</button>
              {view.hintsEnabled ? <button type="button" onClick={onHint} disabled={busy}>Show a hint</button> : null}
            </div>
          )}
          {interactive && view.hintsEnabled && showStars && <p className="note">Using a hint skips the On your own star.</p>}

          {hint && <p className="hint">Hint: {story ? plainHint(hint) : hint}</p>}
          {!locked && !goalRevealed && status && <p role="status">{status}</p>}
        </section>
        {workedStep === null || workedStep === 3 ? (
          <form
            className="filing"
            onSubmit={(event) => {
              event.preventDefault();
              onSubmit();
            }}
          >
            <fieldset disabled={locked || busy} className="stack">
              <legend>{locked ? "Headline filed" : "File your headline"} <span>{Object.values(draft).filter(Boolean).length} / 4</span></legend>
              <p className="question">{story && <><strong>Main question</strong><br /></>}{workedStep !== null ? "Which centre has the higher pass rate in both starting groups in the finished table?" : prompts.question}</p>
              {!story && <p className="note">Overall means all rows together. By group means comparing the columns in each group separately. An arm is a group assigned at the start of a trial.</p>}
              <div role="group" aria-labelledby="cmp">
                <p id="cmp">How should you compare the results?</p>
                {COMPARISON_CHOICES.map((choice) => (
                  <label key={choice.value}>
                    <input
                      type="radio" required
                      name="comparison"
                      checked={draft.comparison === choice.value}
                      onChange={() => onDraft({ ...draft, comparison: choice.value })}
                    />
                    {story?.together ? (
                      <span><strong>{choice.label}</strong><br />{choice.value === "overall" ? story.together : story.separate}</span>
                    ) : choice.label}
                  </label>
                ))}
              </div>
              <div role="group" aria-labelledby="row">
                <p id="row">{"row" in prompts ? prompts.row : "Which row gives the numbers the question asks for?"}</p>
                {view.commit.rows.map((row) => (
                  <label key={row.id}>
                    <input
                      type="radio" required
                      name="row"
                      checked={draft.rowId === row.id}
                      onChange={() => onDraft({ ...draft, rowId: row.id })}
                    />
                    {row.label}
                  </label>
                ))}
              </div>
              <div role="group" aria-labelledby="headline">
                <p id="headline">{story ? "Which headline answers the main question?" : "Which headline fits?"}</p>
                {view.commit.headlineOptions.map((option) => (
                  <label key={option.token}>
                    <input
                      type="radio" required
                      name="headline"
                      checked={draft.headline === option.token}
                      onChange={() => onDraft({ ...draft, headline: option.token })}
                    />
                    {plainHeadline(option.label, view.programs)}
                  </label>
                ))}
              </div>
              <div role="group" aria-labelledby="limitation">
                <p className="claim">{story ? <><strong>Check this claim</strong><br />{story.claim}</> : view.commit.claimToEvaluate}</p>
                <p id="limitation">{story ? "What’s the best reply to this claim?" : "Which statement best explains whether the claim is fair?"}</p>
                {view.commit.evidenceOptions.map((option) => (
                  <label key={option.token}>
                    <input
                      type="radio" required
                      name="limitation"
                      checked={draft.limitation === option.token}
                      onChange={() => onDraft({ ...draft, limitation: option.token })}
                    />
                    {plainReason(option.label)}
                  </label>
                ))}
              </div>
              {!locked && <button type="submit">File headline <Icon name="arrow" /></button>}
            </fieldset>
          </form>
        ) : null}
      </div>
      {error && <p role="alert">{error}</p>}
      {locked && <div ref={receipt} tabIndex={-1} className="receipt stack">
        {goalRevealed && goalMet && <strong>Your table meets the goal.</strong>}
        {status && <p role="status">{status}</p>}
        {view.kind !== "test" && showStars && stars && <p data-star-lines="yes">{starCount(stars)} of 3 stars. {starLines(stars).join(" ")}</p>}
        {view.kind !== "test" && (correction || corrections?.length) ? (
          <CorrectionView items={corrections ?? (correction ? [correction] : [])} levelsFor={id => id === view.id ? view.levels : []} />
        ) : null}
      </div>}
    </div>
  );
}
