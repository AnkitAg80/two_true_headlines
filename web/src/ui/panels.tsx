import { useState } from "react";
import { CONSENT_PARAGRAPHS, DEMO_WARNING, JUDGE_NOTE, RETURN_TEXT } from "./copy";
import type { NextView } from "../types";

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  return (
    <>
      <button
        type="button"
        onClick={() => {
          const write = typeof navigator !== "undefined" ? navigator.clipboard?.writeText(text) : undefined;
          if (!write) { setState("failed"); return; }
          write.then(() => setState("done"), () => setState("failed"));
        }}
      >
        {label}
      </button>
      <span role="status">{state === "done" ? "Copied." : state === "failed" ? "Copy did not work. Select the code and copy it by hand." : ""}</span>
    </>
  );
}

export function ConsentForm({
  inviteHint,
  notice,
  studyOpen = false,
  onAccept,
  onDecline,
  onBack,
}: {
  inviteHint: string | null;
  notice: string | null;
  studyOpen?: boolean;
  onAccept: (code: string) => void;
  onDecline: () => void;
  onBack?: () => void;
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
      {inviteHint ? <p>{inviteHint}</p> : null}
      <label>
        Invitation code
        <input name="code" autoComplete="off" required={!studyOpen} aria-describedby={studyOpen ? "code-hint" : undefined} />
      </label>
      {studyOpen ? <p id="code-hint">Leave blank to get an anonymous code</p> : null}
      <label>
        <input type="checkbox" name="agree" value="yes" required />
        I agree to take part.
      </label>
      <div className="row">
        <button type="submit">Accept and begin</button>
        <button type="button" onClick={onDecline}>Decline</button>
        {onBack ? <button type="button" onClick={onBack}>Back</button> : null}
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

export function DemoIntro({ onBegin, onBack }: { onBegin: () => void; onBack?: () => void }) {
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
      <div className="row">
        <button type="submit">Open the level map</button>
        {onBack ? <button type="button" onClick={onBack}>Back</button> : null}
      </div>
    </form>
  );
}

export function CodeForm({
  error,
  onStart,
  onResume,
  onBack,
}: {
  error: string | null;
  onStart: () => void;
  onResume: (code: string) => void;
  onBack?: () => void;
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
      {onBack ? <button type="button" onClick={onBack}>Back</button> : null}
    </div>
  );
}

export function ParticipantCodeNotice({ code, onContinue }: { code: string; onContinue: () => void }) {
  return (
    <section className="stack">
      <h2>Your anonymous code</h2>
      <p>Write this code down. You need it to come back for the delayed form. It is shown once: <strong>{code}</strong></p>
      <div className="row">
        <CopyButton text={code} />
        <button type="button" onClick={onContinue}>I saved it, start the pre-test</button>
      </div>
    </section>
  );
}

export function ResumeNotice({ code, onHide }: { code: string; onHide: () => void }) {
  return (
    <section className="stack">
      <h2>Write this code down</h2>
      <p>This resume code is shown once: <strong>{code}</strong></p>
      <div className="row">
        <CopyButton text={code} />
        <button type="button" onClick={onHide}>I wrote this down</button>
      </div>
    </section>
  );
}

export function JudgeBanner() {
  return <p className="note">{JUDGE_NOTE}</p>;
}
