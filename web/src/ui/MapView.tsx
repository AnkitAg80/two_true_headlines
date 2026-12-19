import { starCount, starLines } from "../unlock";
import type { MapView as MapData } from "../types";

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
        <h2>Level map</h2>
        <button type="button" onClick={onExit}>Leave the game</button>
      </div>
      <p>Stars never lock a level. Finish every puzzle in a level to open the next. Replays keep the first stars.</p>
      {map.levels.map((level) => (
        <section key={level.level_id} aria-labelledby={`level-${level.level_id}`}>
          <h3 id={`level-${level.level_id}`}>Level {level.level_id}. {level.name}</h3>
          <ul className="map">
            {level.puzzles.map((puzzle) => {
              const locked = puzzle.locked === true;
              const complete = puzzle.complete === true;
              const stars = puzzle.stars;
              return (
                <li key={puzzle.puzzle_id}>
                  <p>
                    <strong>{puzzle.puzzle_id} {puzzle.title}</strong>
                    {locked ? " Locked. Finish the previous level." : complete ? " Complete." : " Open."}
                    {puzzle.active ? " In progress." : ""}
                  </p>
                  {stars ? (
                    <p data-star-lines="yes">{starCount(stars)} of 3 stars. {starLines(stars).join(" ")}</p>
                  ) : complete ? <p>0 of 3 stars.</p> : null}
                  {locked ? null : (
                    <button type="button" onClick={() => onOpen(puzzle.puzzle_id, complete ? "replay" : "play")}>
                      {complete ? `Replay ${puzzle.title}` : puzzle.active ? `Resume ${puzzle.title}` : `Open ${puzzle.title}`}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
