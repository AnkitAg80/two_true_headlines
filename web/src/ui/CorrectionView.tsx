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
  levelsFor,
}: {
  items: Correction[];
  levelsFor: (caseId: string) => { id: string; label: string }[];
}) {
  return (
    <div data-correction="yes" className="stack">
      <h2>After filing</h2>
      {items.map((item) => {
        const same = sameCells(item.original, item.submitted);
        return (
          <article key={item.case_id}>
            {same ? <TableBlock caption="Filed counts" table={item.submitted} levels={levelsFor(item.case_id)} /> : (
              <>
                <TableBlock caption="Starting counts" table={item.original} levels={levelsFor(item.case_id)} />
                <TableBlock caption="Filed counts" table={item.submitted} levels={levelsFor(item.case_id)} />
              </>
            )}
            <h3>Two headlines that fit</h3>
            <ul>
              {item.headlines.map((line) => <li key={line}>{line}</li>)}
            </ul>
            {item.explanation.trim() ? <p>{item.explanation}</p> : null}
          </article>
        );
      })}
    </div>
  );
}
