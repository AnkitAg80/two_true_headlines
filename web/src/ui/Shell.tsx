import { buttonFeedback } from "./interaction";
import { starCount, type PuzzleDef } from "../unlock";
import type { Stars } from "../types";
import { Icon } from "./Icon";
import { useEffect, useRef, type ReactNode } from "react";
import { showsGameChrome, showsStars, type Page } from "./surfaces";

export function Shell({ page, children, onHome, puzzle, stars }: { page: Page; children: ReactNode; onHome?: () => void; puzzle?: PuzzleDef | null; stars?: Stars | null }) {
  const help = useRef<HTMLDialogElement>(null);
  useEffect(buttonFeedback, []);
  return (
    <>
      <a className="skip" href="#desk">Skip to the desk</a>
      <header className={page === "home" ? "mast front-page" : "mast"}>
        <div className="nameplate">
          <h1 className="brand">Two <em>True</em> Headlines</h1>
        </div>
        {puzzle && <span className="mast-level">Level {puzzle.level_id} <span aria-label={stars ? starCount(stars) + " stars" : "Stars pending"}>{stars ? "★".repeat(starCount(stars)) + "☆".repeat(3 - starCount(stars)) : "☆☆☆"}</span></span>}
        {onHome && <button className="quiet home-link" type="button" onClick={onHome} aria-label="Home">← <span>Home</span></button>}
        <button className="quiet help" type="button" onClick={() => help.current?.showModal()} aria-label="How to play">
          <Icon name="help" /><span>How to play</span>
        </button>
      </header>
      <dialog className="drawer" ref={help} aria-labelledby="guide">
        <button className="quiet close" aria-label="Close" onClick={() => help.current?.close()}><Icon name="close" /></button>
        <h2 id="guide">How to play</h2>
        <ol className="stack">
          <li><strong>Read the story.</strong> The editor needs a headline that answers a specific question. All figures are hypothetical.</li>
          <li><strong>Check the table.</strong> Compare the two columns. Open the group breakdown for a closer look.</li>
          <li><strong>In a build puzzle, swap outcomes.</strong> Drag a filled symbol to another row in its column. Or pick a filled symbol, then an empty symbol in a different row of the same column. Press Escape to cancel a selection.</li>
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
