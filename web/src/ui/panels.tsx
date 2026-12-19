import { CONSENT_PARAGRAPHS, DEMO_WARNING, JUDGE_NOTE, MOCK_INVITE_HINT, RETURN_TEXT } from "./copy";
import type { NextView } from "../types";

export function ConsentForm({
  mockHint,
  notice,
  onAccept,
  onDecline,
}: {
  mockHint: boolean;
  notice: string | null;
  onAccept: (code: string) => void;
  onDecline: () => void;
}) {
  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const code = String(data.get("code") ?? "");
        const agreed = data.get("agree") === "yes";
        if (!agreed) return;
        onAccept(code.trim());
      }}
    >
      <h2>Study consent</h2>
      {CONSENT_PARAGRAPHS.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
      {mockHint ? <p>{MOCK_INVITE_HINT}</p> : null}
      <label>
        Invitation code
        <input name="code" autoComplete="off" required />
      </label>
      <label>
        <input type="checkbox" name="agree" value="yes" />
        I agree to take part.
      </label>
      <div className="row">
        <button type="submit">Accept and begin</button>
        <button type="button" onClick={onDecline}>Decline</button>
      </div>
      {notice ? <p role="status">{notice}</p> : null}
    </form>
  );
}

export function WaitingPanel({ next }: { next: NextView }) {
  return (
    <section className="stack">
      <h2>The delayed form is not open yet</h2>
      <p>{RETURN_TEXT}</p>
      {next.available_at ? <p>Opens at {next.available_at}.</p> : null}
    </section>
  );
}

export function IncompletePanel({ next }: { next: NextView }) {
  const reason = next.terminal_reason === "main_timeout"
    ? "Main practice ended before the coaching desk was filed."
    : "The core session was still unfinished when the study closed.";
  return (
    <section className="stack">
      <h2>This session is incomplete</h2>
      <p>{reason}</p>
      {next.terminal_reason ? <p>Reason code: {next.terminal_reason}.</p> : null}
    </section>
  );
}

export function DelayedMissingPanel() {
  return (
    <section className="stack">
      <h2>The delayed form was missed</h2>
      <p>The study closed before the delayed form was finished. This session is marked delayed_missing.</p>
    </section>
  );
}

export function CompletePanel() {
  return (
    <section className="stack">
      <h2>Study complete</h2>
      <p>The study record is complete. Thank you.</p>
    </section>
  );
}

export function DemoIntro({ onBegin }: { onBegin: () => void }) {
  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        if (data.get("ack") !== "yes") return;
        onBegin();
      }}
    >
      <h2>On this browser</h2>
      <p>{DEMO_WARNING}</p>
      <label>
        <input type="checkbox" name="ack" value="yes" required />
        I understand unfinished puzzles are not kept.
      </label>
      <button type="submit">Open the level map</button>
    </form>
  );
}

export function CodeForm({
  error,
  onStart,
  onResume,
}: {
  error: string | null;
  onStart: () => void;
  onResume: (code: string) => void;
}) {
  return (
    <div className="stack">
      <h2>Resume code</h2>
      <p>A new game shows a resume code once. Write it down. It is not put in the link.</p>
      <button type="button" onClick={onStart}>Start a new game</button>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          onResume(String(data.get("resume") ?? "").trim());
        }}
      >
        <label>
          Resume code
          <input name="resume" autoComplete="off" required />
        </label>
        <button type="submit">Resume</button>
      </form>
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
}

export function ResumeNotice({ code, onHide }: { code: string; onHide: () => void }) {
  return (
    <section className="stack">
      <h2>Write this code down</h2>
      <p>This resume code is shown once: <strong>{code}</strong></p>
      <button type="button" onClick={onHide}>I wrote this down</button>
    </section>
  );
}

export function JudgeBanner() {
  return <p className="note">{JUDGE_NOTE}</p>;
}
