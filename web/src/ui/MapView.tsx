import { puzzleById, starCount, starLines } from "../unlock";
import type { MapView as MapData } from "../types";

/** Plain-language topic for each puzzle (the server title is the fictional newspaper's name). */
const TOPICS: Record<string, string> = {
  "L1-1": "Which hospital is safer?",
  "L1-2": "Which bus company is more on time?",
  "L1-3": "Which animal shelter finds more homes?",
  "L2-1": "Coaching centres: build the trick yourself",
  "L2-2": "Clinics: build the trick",
  "L2-3": "Coding bootcamps: build the trick",
  "L3-1": "Schools with 3 groups",
  "L3-2": "Tutors with 3 groups",
  "L3-3": "Hospitals with 3 groups",
  "L4-1": "Who made more free throws?",
  "L4-2": "Did the tutoring programme work?",
  "L4-3": "Which school district passed more students?",
  L5: "Final test: 3 new stories, no hints",
};

/** What each level teaches, in one plain sentence. */
const LEVEL_GOALS: Record<string, string> = {
  "1": "Look at a table and decide: is the overall number honest, or is it hiding something? (Sometimes it's honest.)",
  "2": "Move students between groups until A wins in every group but B still wins overall. You make the paradox happen.",
  "3": "The same, but with 3 groups. Harder.",
  "4": "Sometimes the overall number IS the right answer, and splitting it would mislead you. Learn when.",
  "5": "Three new stories, no hints. Write the honest headline.",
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
  return (
    <div className="stack">
      <div className="row">
        <h2>Choose a puzzle</h2>
        <button type="button" onClick={onExit}>← Back</button>
      </div>
      <p>Finish all puzzles in a level to unlock the next one. You earn up to 3 stars per puzzle for good thinking, never for speed.</p>
      {map.levels.map((level) => {
        const num = level.level_id.replace(/^L/, "");
        return (
        <section key={level.level_id} aria-labelledby={`level-${level.level_id}`}>
          <h3 id={`level-${level.level_id}`}>Level {num}: {level.name}</h3>
          {LEVEL_GOALS[num] ? <p className="muted">{LEVEL_GOALS[num]}</p> : null}
          <ul className="map">
            {level.puzzles.map((puzzle) => {
              const locked = puzzle.locked === true;
              const complete = puzzle.complete === true;
              const stars = puzzle.stars;
              return (
                <li key={puzzle.puzzle_id}>
                  <p>
                    <strong>{puzzleTitle(puzzle.puzzle_id, puzzle.title)}</strong>
                    {locked ? " 🔒" : complete ? " ✓ Done" : ""}
                    {puzzle.active ? " (in progress)" : ""}
                  </p>
                  {stars ? (
                    <p data-star-lines="yes">{starCount(stars)} of 3 stars. {starLines(stars).join(" ")}</p>
                  ) : complete ? <p>0 of 3 stars.</p> : null}
                  {locked ? null : (
                    <button type="button" onClick={() => onOpen(puzzle.puzzle_id, complete ? "replay" : "play")}>
                      {complete ? "Play again" : puzzle.active ? "Continue" : "Start"}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
        );
      })}
    </div>
  );
}
