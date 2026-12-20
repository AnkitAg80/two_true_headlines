import { Awards, FilingSheet, HintDrawer, PrintedLine, Printer } from "./Press";
import { useEffect, useRef, useState } from "react";
import { countLabel } from "../fraction";
import { COMPARISON_CHOICES } from "../options";
import { selectionOnKey, type Seat, type Selection } from "../selection";
import type { Cells, Correction, PublicCaseView, Stars } from "../types";
import { starCount, starLines } from "../unlock";
import { EDITOR_HELP, WORKED_STEPS } from "./copy";
import { CorrectionView } from "./CorrectionView";
import type { Draft } from "./draft";
import { gameQuestions, plainHeadline, plainHint, plainReason, studyPrompts } from "./gameQuestions";
import { Icon } from "./Icon";
import { Evidence } from "./Evidence";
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
  onSwap,
  toast,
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
  onSwap?: (program: "A" | "B", passFrom: string, passTo: string) => void;
  toast?: string;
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
  const [step, setStep] = useState(0);
  const [notice, setNotice] = useState("");
  const filing = useRef<HTMLFormElement>(null);
  const answers = [draft.comparison, draft.rowId, draft.headline, draft.limitation];
  const count = answers.filter(Boolean).length;
  const chosen = view.commit.headlineOptions.find(option => option.token === draft.headline);
  const printed = chosen ? plainHeadline(chosen.label, view.programs) : "";
  useEffect(() => {
    if (!toast) return;
    setNotice(toast);
    const timer = setTimeout(() => setNotice(""), 1800);
    return () => clearTimeout(timer);
  }, [toast, view.last_seq]);
  function turnPage(next: number) {
    setStep(next);
    requestAnimationFrame(() => filing.current?.querySelector<HTMLInputElement>('[role="group"]:not([hidden]) input')?.focus());
  }
  const receipt = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (locked || goalRevealed) {
      receipt.current?.focus();
      receipt.current?.scrollIntoView({ block: "start" });
    }
  }, [locked, goalRevealed]);

  const nouns = story?.nouns ?? view.story.outcomeNouns ?? (view.commit.metric.includes("pass rate")
    ? { pass: "passed", fail: "did not pass" }
    : undefined);
  const action = story?.nouns ?? { pass: "pass", fail: "fail" };
  const groups = view.levels.map(level => level.label).join(", ");

  return (
    <div className={error ? "desk bounced" : "desk"} data-line={view.programs.B === "Green Line" ? "green" : undefined} onKeyDown={(event) => {
      if (selectionOnKey(event.key) === "clear") onClear();
    }}>
      <header className="story">
        <Printer />
        <p className="kicker">{view.story.outlet} · Draft · <span data-hypothetical="true" title="All figures are fictional">HYPOTHETICAL DATA</span></p>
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
                : story ? <>Drag a filled token to another row in the same column. Or tap “{action.pass}”, then “{action.fail}” in that other row. Watch the percentages change.</> : EDITOR_HELP}
              {!story && view.story.outcomeNouns && view.story.outcomeNouns.pass !== "passed" && (
                <> Here, pass means “{view.story.outcomeNouns.pass}” and fail means “{view.story.outcomeNouns.fail}”.</>
              )}
            </p>
          )}
          <Evidence key={view.id} view={view} shown={shown} nouns={nouns} action={action}
            selection={selection} busy={busy} interactive={interactive} showGroups={showGroups}
            onSelect={onSelect} onClear={onClear} onSwap={onSwap} />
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
              {view.hintsEnabled && <HintDrawer hint={hint && (story ? plainHint(hint) : hint)} request={onHint} busy={busy} />}
            </div>
          )}
          {interactive && view.hintsEnabled && showStars && <p className="note">Using a hint skips the On your own star.</p>}

          {hint && !view.hintsEnabled && <p className="hint">Hint: {hint}</p>}
          {notice && <p role="status" className="undo-toast">{notice}</p>}
          {!locked && !goalRevealed && status && <p role="status">{status}</p>}
        </section>
        {workedStep === null || workedStep === 3 ? (
          <FilingSheet close={locked || goalRevealed} count={count}>
          <form ref={filing}
            className="filing" hidden={locked}
            onSubmit={(event) => {
              event.preventDefault();
              if (count === 4 && step === 3) onSubmit();
              else turnPage(step < 3 ? step + 1 : answers.findIndex(v => !v));
            }}
          >
            <fieldset disabled={locked || busy} className="stack">
              <legend>{locked ? "Headline filed" : "File your headline"} <span>{count} / 4</span></legend>
              <p className="question">{story && <><strong>Main question</strong><br /></>}{workedStep !== null ? "Which centre has the higher pass rate in both starting groups in the finished table?" : prompts.question}</p>
              {!story && <p className="note">Overall means all rows together. By group means comparing the columns in each group separately. An arm is a group assigned at the start of a trial.</p>}
              <div className="file-tabs" aria-label="Filing steps">
                {["Compare", "Evidence", "Headline", "Claim"].map((label, i) =>
                  <button type="button" key={label} aria-current={i === step ? "step" : undefined}
                    onClick={() => turnPage(i)}>{answers[i] ? "✓" : i + 1} {label}</button>
                )}
              </div>
              <div role="group" aria-labelledby="cmp" hidden={step !== 0}>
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
              <div role="group" aria-labelledby="row" hidden={step !== 1}>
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
              <div role="group" aria-labelledby="headline" hidden={step !== 2}>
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
              <div role="group" aria-labelledby="limitation" hidden={step !== 3}>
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
              {printed && !locked && <div className="proof"><small>Your draft</small><PrintedLine key={printed} text={printed} /></div>}
              <div className="file-actions row">
                {step > 0 && <button type="button" onClick={() => turnPage(step - 1)}>Back</button>}
                {(step < 3 || count < 4) && <button type="button" className="primary" disabled={!answers[step]}
                  onClick={() => turnPage(step < 3 ? step + 1 : answers.findIndex(v => !v))}>Next <Icon name="arrow" /></button>}
                <button type="submit" hidden={step !== 3 || count !== 4} disabled={step !== 3 || count !== 4}>
                  File headline <Icon name="arrow" />
                </button>
              </div>
              {error && <p role="alert" className="sheet-error">{error}</p>}
            </fieldset>
          </form>
          </FilingSheet>
        ) : null}
      </div>
      {error && <p role="alert">{error}</p>}
      {locked && <div ref={receipt} tabIndex={-1} className="receipt stack">
        <div className="imprint">
          <Printer />
          <div className="proof"><small>Your printed headline</small><PrintedLine text={printed} /></div>
          <strong className="file-stamp">Filed</strong>
        </div>
        {goalRevealed && goalMet && <strong>Your table meets the goal.</strong>}
        {status && <p role="status">{status}</p>}
        {view.kind !== "test" && showStars && stars && <Awards count={starCount(stars)} />}
        {view.kind !== "test" && showStars && stars && <p data-star-lines="yes">{starCount(stars)} of 3 stars. {starLines(stars).join(" ")}</p>}
        {view.kind !== "test" && (correction || corrections?.length) ? (
          <CorrectionView printed={printed} items={corrections ?? (correction ? [correction] : [])} levelsFor={id => id === view.id ? view.levels : []} />
        ) : null}
      </div>}
    </div>
  );
}
