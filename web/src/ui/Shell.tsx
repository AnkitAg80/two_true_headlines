import { Icon } from "./Icon";
import { useRef, type ReactNode } from "react";
import { showsGameChrome, showsStars, type Page } from "./surfaces";

export function Shell({ page, children, onHome }: { page: Page; children: ReactNode; onHome?: () => void }) {
  const help = useRef<HTMLDialogElement>(null);
  return (
    <>
      <a className="skip" href="#desk">Skip to the desk</a>
      <header className="mast">
        <h1 className="brand"><Icon name="paper" />Two True Headlines</h1>
        <p className="stamp" data-hypothetical="true" title="All figures are fictional">HYPOTHETICAL</p>
        {onHome && <button className="quiet" type="button" onClick={onHome}>← Home</button>}
        <button className="quiet help" type="button" onClick={() => help.current?.showModal()} aria-label="How to play">
          <Icon name="help" /><span>How to play</span>
        </button>
      </header>
      <dialog ref={help} aria-labelledby="guide">
        <button className="quiet close" aria-label="Close" onClick={() => help.current?.close()}><Icon name="close" /></button>
        <h2 id="guide">How to play</h2>
        <ol className="stack">
          <li><strong>Read the story.</strong> The editor needs a headline that answers a specific question. All figures are hypothetical.</li>
          <li><strong>Check the table.</strong> Compare the two columns. Open the group breakdown for a closer look.</li>
          <li><strong>In a build puzzle, swap outcomes.</strong> Pick a filled symbol, then an empty symbol in a different row of the same column. Press Escape to cancel a selection.</li>
          <li><strong>File your headline.</strong> Choose how to compare the results, pick a row as evidence, select a headline and respond to the reader’s claim.</li>
        </ol>
        <button type="button" className="primary" onClick={() => help.current?.close()}>Got it</button>
      </dialog>
      <main
        id="desk"
        data-surface={page}
        data-game-chrome={showsGameChrome(page) ? "yes" : "no"}
        data-stars={showsStars(page) ? "yes" : "no"}
      >
        {children}
      </main>
    </>
  );
}
