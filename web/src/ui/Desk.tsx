import { useEffect, useState } from "react";
import { countLabel, displayPercent, overall, plural } from "../fraction";
import { COMPARISON_CHOICES } from "../options";
import { selectionOnKey, type Seat, type Selection } from "../selection";
import type { Cell, Cells, Correction, PublicCaseView, Stars } from "../types";
import { starCount, starLines } from "../unlock";
import { EDITOR_HELP, WORKED_STEPS } from "./copy";
import { CorrectionView } from "./CorrectionView";
import type { Draft } from "./draft";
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
}) {
  // Worked example: step 1 shows the starting table, steps 2-3 the validated end table.
  // (The server's state for this arm is controlEnd, so `cells` cannot be used for step 1.)
  const shown =
    workedStep === 1 && view.start ? view.start
    : workedStep !== null && workedStep > 1 && view.controlEnd ? view.controlEnd
    : cells;
  const interactive = view.interactive && workedStep === null && !locked;
  const aTotal = overall(shown, "A");
  const bTotal = overall(shown, "B");
  const levelsFor = () => view.levels;

  return (
    <div
      className="stack"
      onKeyDown={(event) => {
        if (selectionOnKey(event.key) === "clear") {
          event.preventDefault();
          onClear();
        }
      }}
    >
      <p className="outlet">{view.story.outlet}</p>
      <h2>{view.story.draftHeadline}</h2>
      <p>{view.story.context}</p>
      <p className="legend">
        <span className="cue cue-a">A, square, {view.programs.A}</span>
        <span className="cue cue-b">B, diamond, {view.programs.B}</span>
      </p>
      {deadline ? <DeadlineNote deadline={deadline} /> : null}
      {view.kind === "build" ? (
        <section data-goal-revealed={goalRevealed ? "yes" : "no"} aria-label="Desk objective">
          <h3>Desk objective</h3>
          <p>{view.objective}</p>
          <p data-locked="yes">
            Totals stay locked. {view.programs.A} {aTotal.passes}/{aTotal.size}. {view.programs.B} {bTotal.passes}/{bTotal.size}.
          </p>
          {goalRevealed ? (
            <p>{goalMet ? "Goal check: the filed table meets the objective." : "Goal check: the filed table does not meet the objective yet."}</p>
          ) : null}
        </section>
      ) : (
        <p data-locked="yes">Combined totals are fixed. {view.programs.A} {aTotal.passes}/{aTotal.size}. {view.programs.B} {bTotal.passes}/{bTotal.size}.</p>
      )}
      {workedStep !== null ? (
        <div className="stack">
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
      {interactive ? <p>{EDITOR_HELP}</p> : null}
      <table data-groups={showGroups ? "open" : "closed"}>
        <caption>{view.story.outlet}. Program A is {view.programs.A}. Program B is {view.programs.B}.</caption>
        <thead>
          <tr>
            <th scope="col">Group</th>
            <th scope="col">{view.programs.A} (A, square)</th>
            <th scope="col">{view.programs.B} (B, diamond)</th>
          </tr>
        </thead>
        <tbody>
          {showGroups ? view.levels.map((level) => (
            <tr key={level.id}>
              <th scope="row">{level.label}</th>
              {(["A", "B"] as const).map((program) => {
                const cell = shown[program][level.id];
                return <td key={program}>{cell ? countLabel(cell, view.story.outcomeNouns) : "—"} <span className="pct">{cell ? `= ${displayPercent(cell.passes, cell.size)}` : ""}</span></td>;
              })}
            </tr>
          )) : null}
          <tr>
            <th scope="row">Combined</th>
            <td>{countLabel(aTotal, view.story.outcomeNouns)} <span className="pct">= {displayPercent(aTotal.passes, aTotal.size)}</span></td>
            <td>{countLabel(bTotal, view.story.outcomeNouns)} <span className="pct">= {displayPercent(bTotal.passes, bTotal.size)}</span></td>
          </tr>
        </tbody>
      </table>
      {interactive && showGroups ? (
        <p aria-live="polite" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
          {view.levels.map((level) => {
            const a = shown.A[level.id];
            const b = shown.B[level.id];
            return `${level.label}: ${view.programs.A} ${a ? countLabel(a, view.story.outcomeNouns) : "—"}, ${view.programs.B} ${b ? countLabel(b, view.story.outcomeNouns) : "—"}.`;
          }).join(" ")}
        </p>
      ) : null}
      {view.breakdownStartsClosed ? (
        <button type="button" onClick={onBreakdown} disabled={showGroups || locked}>
          {showGroups ? "Group breakdown open" : "Open group breakdown"}
        </button>
      ) : null}
      {interactive ? (
        <div className="cards">
          {view.levels.map((level) => (
            <article key={level.id} className="card">
              <h3>{level.label}</h3>
              <div className="pair">
                {(["A", "B"] as const).map((program) => {
                  const cell = shown[program][level.id];
                  if (!cell) return null;
                  const shape = program === "A" ? "square" : "diamond";
                  const pressed = selection.kind === "pass" && selection.program === program && selection.levelId === level.id;
                  return (
                    <div key={program}>
                      <p className={program === "A" ? "cue cue-a" : "cue cue-b"}>{view.programs[program]}</p>
                      <p aria-hidden="true">{marks(cell, shape)}</p>
                      <button
                        type="button"
                        disabled={busy || cell.passes <= 0}
                        aria-pressed={pressed}
                        onClick={() => onSelect({ program, levelId: level.id, kind: "pass" })}
                      >
                        Select a pass, {view.programs[program]}, {level.label}, {shape}, {cell.passes} of {cell.size}
                      </button>
                      <button
                        type="button"
                        disabled={busy || cell.passes >= cell.size}
                        onClick={() => onSelect({ program, levelId: level.id, kind: "fail" })}
                      >
                        Select a failure, {view.programs[program]}, {level.label}, {shape}, {plural(cell.size - cell.passes, "failure", "failures")}
                      </button>
                    </div>
                  );
                })}
              </div>
            </article>
          ))}
          <div className="row">
            <button type="button" onClick={onUndo} disabled={busy}>Undo</button>
            <button type="button" onClick={onRedo} disabled={busy}>Redo</button>
            <button type="button" onClick={onReset} disabled={busy}>Reset</button>
            {view.hintsEnabled ? <button type="button" onClick={onHint} disabled={busy}>Show a hint</button> : null}
          </div>
        </div>
      ) : null}
      {view.hintsEnabled ? <p className="note">Using a hint skips the On your own star.</p> : null}
      {hint ? <p>Hint: {hint}</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      {status ? <p role="status">{status}</p> : null}
      {workedStep === null || workedStep === 3 ? (
        <form
          className="stack"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
        >
          <fieldset disabled={locked || busy} className="stack">
            <legend>File the desk</legend>
            <div>
              <p id="cmp">Which comparison answers the question?</p>
              {COMPARISON_CHOICES.map((choice) => (
                <label key={choice.value}>
                  <input
                    type="radio"
                    name="comparison"
                    checked={draft.comparison === choice.value}
                    onChange={() => onDraft({ ...draft, comparison: choice.value })}
                  />
                  {choice.label}
                </label>
              ))}
            </div>
            <div>
              <p id="row">Which row are you citing? Names only.</p>
              {view.commit.rows.map((row) => (
                <label key={row.id}>
                  <input
                    type="radio"
                    name="row"
                    checked={draft.rowId === row.id}
                    onChange={() => onDraft({ ...draft, rowId: row.id })}
                  />
                  {row.label}
                </label>
              ))}
            </div>
            <div>
              <p>{view.commit.question}</p>
              {view.commit.headlineOptions.map((option) => (
                <label key={option.token}>
                  <input
                    type="radio"
                    name="headline"
                    checked={draft.headline === option.token}
                    onChange={() => onDraft({ ...draft, headline: option.token })}
                  />
                  {option.label}
                </label>
              ))}
            </div>
            <div>
              <p>{view.commit.claimToEvaluate}</p>
              <p>Which consideration addresses that claim?</p>
              {view.commit.evidenceOptions.map((option) => (
                <label key={option.token}>
                  <input
                    type="radio"
                    name="limitation"
                    checked={draft.limitation === option.token}
                    onChange={() => onDraft({ ...draft, limitation: option.token })}
                  />
                  {option.label}
                </label>
              ))}
            </div>
            <button type="submit">File headline</button>
          </fieldset>
        </form>
      ) : null}
      {showStars && stars ? <p data-star-lines="yes">{starCount(stars)} of 3 stars. {starLines(stars).join(" ")}</p> : null}
      {correction || (corrections && corrections.length > 0) ? (
        <CorrectionView items={corrections ?? (correction ? [correction] : [])} levelsFor={levelsFor} />
      ) : null}
    </div>
  );
}
