import { LevelArt } from "./LevelArt";
import "./map.css";
import { Icon } from "./Icon";
import { puzzleById, starCount, starLines } from "../unlock";
import type { MapView as MapData } from "../types";

/** Plain-language topic for each puzzle (the server title is the fictional newspaper's name). */
const TOPICS: Record<string, string> = {
  "L1-1": "Which hospital had a higher survival rate?",
  "L1-2": "Which bus line arrived on time more often?",
  "L1-3": "Which shelter had a higher adoption rate?",
  "L2-1": "Compare exam results at two centres",
  "L2-2": "Compare patient recovery at two clinics",
  "L2-3": "Compare job placements after training",
  "L3-1": "Schools with 3 groups",
  "L3-2": "Tutors with 3 groups",
  "L3-3": "Hospitals with 3 groups",
  "L4-1": "Who made more free throws?",
  "L4-2": "Compare exam results in a tutoring trial",
  "L4-3": "Which district had the higher graduation rate?",
  L5: "Final test: 3 new stories, no hints",
};

/** What each level teaches, in one plain sentence. */
const LEVEL_GOALS: Record<string, string> = {
  "1": "Read the results for everyone together. Then open the table to see whether the same side leads in each group.",
  "2": "Swap results between two rows. Make A’s percentage higher in both rows while B stays ahead overall.",
  "3": "Now A must lead in three rows at once. Watch how each swap changes two rows.",
  "4": "Choose the comparison that answers the reporter’s question. Think about who the report covers.",
  "5": "Check three new stories on your own. You’ll see the explanations after the last one.",
};

/** A puzzle with several stories is named for the puzzle, not for its first story. */
export function puzzleTitle(id: string, serverTitle: string): string {
  if (TOPICS[id]) return TOPICS[id];
  const def = puzzleById(id);
  if (def && def.case_ids.length > 1) return `${def.title} (${def.case_ids.length} stories)`;
  return serverTitle;
}

export function MapView({
  map,
  onOpen,
  onExit,
}: {
  map: MapData;
  onOpen: (puzzleId: string, mode: "play" | "replay") => void;
  onExit: () => void;
}) {
  const puzzles = map.levels.flatMap(level => level.puzzles);
  const completed = puzzles.filter(puzzle => puzzle.complete).length;
  const available = puzzles.filter(puzzle => !puzzle.locked && !puzzle.complete);
  const next = available.find(puzzle => puzzle.active) ?? available[0];
  const earned = puzzles.reduce((sum, puzzle) => sum + (puzzle.stars ? starCount(puzzle.stars) : 0), 0);
  const current = map.levels.find(level => next && level.puzzles.includes(next));
  const ordered = current ? [current, ...map.levels.filter(level => level !== current)] : map.levels;
  return (
    <div className="levels newsroom">
      <div className="row">
        <p className="kicker">Level map</p>
        <button type="button" onClick={onExit}>← Back</button>
      </div>
      <header className="board-head">
        <h2>{completed === puzzles.length ? "Edition complete!" : "Choose a puzzle"}</h2>
        <div className="board-progress">
          <strong>{completed} of {puzzles.length} complete</strong>
          <strong><span aria-hidden="true">★ </span>{earned} / {puzzles.length * 3} stars</strong>
          <progress value={completed} max={puzzles.length} aria-label="Puzzles completed" />
        </div>
      </header>
      <p>Finish a level to unlock the next. Earn stars for good thinking, never for speed.</p>
      <div className="folders">
        {ordered.map(level => {
          const num = level.level_id.replace(/^L/, "");
          const locked = level.puzzles.every(puzzle => puzzle.locked);
          const active = level === current;
          const done = level.puzzles.every(puzzle => puzzle.complete);
          return (
            <article key={level.level_id} aria-labelledby={`level-${num}`}
              className={`folder ${active ? "current" : locked ? "sealed" : ""}`}
              onPointerMove={event => {
                if (event.pointerType !== "mouse" || !window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
                const card = event.currentTarget;
                const bounds = card.getBoundingClientRect();
                card.style.setProperty("--rx", (0.5 - (event.clientY - bounds.top) / bounds.height) * 4 + "deg");
                card.style.setProperty("--ry", ((event.clientX - bounds.left) / bounds.width - 0.5) * 4 + "deg");
              }}>
              <div className="folder-cover">
                <span aria-hidden="true" className="issue-no">0{num}</span>
                <LevelArt level={num} />
                <strong className="folder-label">
                  {locked && <Icon name="lock" />}
                  {active ? "On your desk" : locked ? "Locked" : done ? "In print" : "Ready"}
                </strong>
              </div>
              <div className="folder-copy">
                <h3 id={`level-${num}`}>Level {num}: {level.name}</h3>
                {LEVEL_GOALS[num] && <p>{LEVEL_GOALS[num]}</p>}
                <ul className="assignments">
                  {level.puzzles.map((puzzle, index) => {
                    const title = puzzleTitle(puzzle.puzzle_id, puzzle.title);
                    const count = puzzle.stars ? starCount(puzzle.stars) : 0;
                    const action = puzzle.complete ? "Play again" : puzzle.active ? "Continue" : "Start";
                    return (
                      <li key={puzzle.puzzle_id} className={puzzle === next ? "up-next" : ""}>
                        <span className="slug" aria-hidden="true">{index+1}</span>
                        <div>
                          <strong>{title}</strong>
                          {puzzle.complete && <span className="printed"> ✓ Done</span>}
                          {puzzle.active && <span> (in progress)</span>}
                          <span className="rating" aria-hidden="true">
                            <b>{"★".repeat(count)}</b>{"☆".repeat(3-count)}
                          </span>
                          {puzzle.stars && <span className="sr-only" data-star-lines="yes">
                            {count} of 3 stars. {starLines(puzzle.stars).join(" ")}
                          </span>}
                        </div>
                        {puzzle.locked ? <span aria-label="Locked"><Icon name="lock" /></span> : (
                          <button type="button" aria-label={action + " · " + title}
                            className={puzzle === next ? "primary" : ""}
                            onClick={event => {
                              const row = event.currentTarget.closest("li");
                              if (row) {
                                row.closest(".folders")?.querySelectorAll("li").forEach(item => item.style.removeProperty("view-transition-name"));
                                row.style.viewTransitionName = "assignment";
                              }
                              onOpen(puzzle.puzzle_id, puzzle.complete ? "replay" : "play");
                            }}>{action}</button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
