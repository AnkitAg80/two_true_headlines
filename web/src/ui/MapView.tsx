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
  return (
    <div className="levels stack">
      <p className="kicker">Level map</p>
      <div className="row">
        <h2>Choose a puzzle</h2>
        <button type="button" onClick={onExit}>← Back</button>
      </div>
      <p>Finish all puzzles in a level to unlock the next one. You earn up to 3 stars per puzzle for good thinking, never for speed.</p>
      <div className="row">
        <progress value={completed} max={puzzles.length} aria-label="Puzzles completed" />
        <strong>{completed} of {puzzles.length} complete</strong>
      </div>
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
                    {complete ? " ✓ Done" : ""}
                    {puzzle.active ? " (in progress)" : ""}
                  </p>
                  {stars ? (
                    <p data-star-lines="yes"><span aria-hidden="true">{"★".repeat(starCount(stars))}{"☆".repeat(3 - starCount(stars))}</span> {starCount(stars)} of 3 stars. {starLines(stars).join(" ")}</p>
                  ) : complete ? <p>0 of 3 stars.</p> : null}
                  {locked ? <span className="row muted"><Icon name="lock" />Locked</span> : (
                    <button type="button" className={complete ? "" : "primary"} onClick={() => onOpen(puzzle.puzzle_id, complete ? "replay" : "play")}>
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
