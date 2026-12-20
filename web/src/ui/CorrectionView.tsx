import { displayPercent, overall, sameCells } from "../fraction";
import type { Cells, Correction, ProgramId } from "../types";

function TableBlock({ caption, table, levels }: { caption: string; table: Cells; levels: { id: string; label: string }[] }) {
  const programs: ProgramId[] = ["A", "B"];
  return (
    <table>
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">Group</th>
          <th scope="col">A</th>
          <th scope="col">B</th>
        </tr>
      </thead>
      <tbody>
        {levels.map((level) => (
          <tr key={level.id}>
            <th scope="row">{level.label}</th>
            {programs.map((program) => {
              const cell = table[program][level.id];
              return (
                <td key={program}>
                  {cell ? `${cell.passes}/${cell.size} (${displayPercent(cell.passes, cell.size)})` : "—"}
                </td>
              );
            })}
          </tr>
        ))}
        <tr>
          <th scope="row">Combined</th>
          {programs.map((program) => {
            const cell = overall(table, program);
            return <td key={program}>{cell.passes}/{cell.size} ({displayPercent(cell.passes, cell.size)})</td>;
          })}
        </tr>
      </tbody>
    </table>
  );
}

export function CorrectionView({
  items,
  printed,
  levelsFor,
}: {
  items: Correction[];
  printed?: string;
  levelsFor: (caseId: string) => { id: string; label: string }[];
}) {
  return (
    <div data-correction="yes" className="stack">
      <h2>Check your reasoning</h2>
      {items.map((item, index) => {
        const same = sameCells(item.original, item.submitted);
        // Earlier stories in a multi-story filing can use different rows.
        const labels = levelsFor(item.case_id);
        const rows = Object.keys(item.submitted.A).map(id =>
          labels.find(level => level.id === id) ?? { id, label: id.replace(/[-_]/g, " ") }
        );
        return (
          <article className="stack" key={item.case_id}>
            {items.length > 1 && <h3>Story {index + 1}</h3>}
            <div className="tables">
              {same ? <TableBlock caption="Filed counts" table={item.submitted} levels={rows} /> : (
                <>
                  <TableBlock caption="Starting counts" table={item.original} levels={rows} />
                  <TableBlock caption="Filed counts" table={item.submitted} levels={rows} />
                </>
              )}
            </div>
            <div className="editions">
              {printed && index === items.length - 1 && <div><h3>Your headline</h3><p>{printed}</p></div>}
              <div><h3>What the table shows</h3>
            <ul>
              {item.headlines.map((line) => <li key={line}>{line}</li>)}
            </ul></div></div>
            {item.explanation.trim() ? <p>{item.explanation
              .replaceAll("acuity groups", "levels of illness")
              .replaceAll("entry bands", "starting skill groups")
              .replaceAll("risk tiers", "risk groups")
              .replaceAll("mild tier", "mild group")
              .replaceAll("severe tier", "severe group")
              .replaceAll("the pooled result", "the overall result")
              .replaceAll("shifting passes", "swapping results")}</p> : null}
          </article>
        );
      })}
    </div>
  );
}
