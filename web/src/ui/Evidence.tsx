import { useLayoutEffect, useRef, type PointerEvent } from "react";
import { displayPercent, overall, plural } from "../fraction";
import type { Seat, Selection } from "../selection";
import type { Cell, Cells, ProgramId, PublicCaseView } from "../types";
import { Icon } from "./Icon";
import "./evidence.css";

type Outcomes = { pass: string; fail: string };
type Props = {
  view: PublicCaseView;
  shown: Cells;
  nouns?: Outcomes;
  action: Outcomes;
  interactive: boolean;
  showGroups: boolean;
  selection: Selection;
  busy: boolean;
  onSelect: (seat: Seat) => void;
  onClear: () => void;
  onSwap?: (program: ProgramId, from: string, to: string) => void;
};

const programs = ["A", "B"] as const;
const motion = () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const ease = "cubic-bezier(.21,.84,.34,1.21)";

// Only the visual counter interpolates. The live region always reads the exact counts.
function Rate({ cell, noun }: { cell: Cell; noun?: string }) {
  const { passes, size } = cell;
  const start = useRef(passes);
  const percent = useRef<HTMLElement>(null);
  const count = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const from = start.current;
    start.current = passes;
    const rate = percent.current;
    const n = count.current;
    if (!rate || !n || from === passes || !motion()) return;
    const began = performance.now();
    let frame: number;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - began) / 360));
      const value = passes + (from - passes) * (1 - t) ** 3;
      rate.textContent = displayPercent(value, size);
      n.textContent = String(Math.round(value));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    tick(began);
    return () => cancelAnimationFrame(frame);
  }, [passes, size]);
  return (
    <div className="rate">
      <strong ref={percent}>{displayPercent(passes, size)}</strong>
      <span><span ref={count}>{passes}</span>/{size} {noun}</span>
    </div>
  );
}

function Bar({ cell }: { cell: Cell }) {
  return <div className="print-track" aria-hidden="true">
    <i style={{ transform: `scaleX(${cell.size ? cell.passes / cell.size : 0})` }} />
  </div>;
}

function ghost(program: ProgramId, filled: boolean) {
  const token = document.createElement("span");
  token.className = "flying-chip";
  token.dataset.program = program;
  token.dataset.filled = String(filled);
  token.setAttribute("aria-hidden", "true");
  document.body.append(token);
  return token;
}

function fly(token: HTMLElement, from: DOMRect, to: DOMRect) {
  if (!motion()) { token.remove(); return; }
  // Place at the final centre, invert the displacement, then play to the new slot.
  const x = from.x + from.width / 2 - to.x - to.width / 2;
  const y = from.y + from.height / 2 - to.y - to.height / 2;
  token.style.left = to.x + to.width / 2 + "px";
  token.style.top = to.y + to.height / 2 + "px";
  token.animate([
    { transform: `translate(${x}px,${y}px)` },
    { transform: `translate(${x * .45 + Math.sign(y) * 25}px,${y * .45}px) scale(1.2)`, offset: .48 },
    { transform: "scale(.55)" }
  ], { duration: 430, easing: ease }).finished.then(() => token.remove(), () => token.remove());
}

type Drag = {
  pointer: number;
  origin: HTMLElement;
  program: ProgramId;
  level: string;
  x: number;
  y: number;
  token?: HTMLElement;
  target?: HTMLElement;
};

// Prefer the actual well. Only allow a near miss outside the table cells.
function destination(table: HTMLTableElement, drag: Drag, x: number, y: number) {
  const valid = [...table.querySelectorAll<HTMLElement>("[data-well]")].filter(node =>
    node.dataset.program === drag.program && node.dataset.well !== drag.level && node.dataset.accept === "yes"
  );
  const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>("td,th");
  if (hit) return valid.find(node => node === hit);
  return valid.find(node => {
    const r = node.getBoundingClientRect();
    return x >= r.left - 14 && x <= r.right + 14 && y >= r.top - 14 && y <= r.bottom + 14;
  });
}

export function Evidence({ view, shown, nouns, action, interactive, showGroups, selection, busy, onSelect, onClear, onSwap }: Props) {
  const grid = useRef<HTMLTableElement>(null);
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const previous = useRef({ shown, showGroups });
  const totals = { A: overall(shown, "A"), B: overall(shown, "B") };

  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { shown, showGroups };
    const table = grid.current!;
    if (!motion()) return;
    if (!before.showGroups && showGroups) {
      // All the branches originate at the former combined bar.
      for (const program of programs) {
        const bars = [...table.querySelectorAll<HTMLElement>(`[data-program="${program}"] .print-track i`)];
        const first = bars[0]?.getBoundingClientRect().top;
        if (first === undefined) continue;
        const total = totals[program];
        const positions = bars.map(bar => bar.getBoundingClientRect().top);
        bars.forEach((bar, i) => bar.animate([
          { transform: `translateY(${first - positions[i]!}px) scaleX(${total.passes / total.size})` },
          { transform: bar.style.transform }
        ], { duration: 510, delay: i * 55, fill: "backwards", easing: "cubic-bezier(.22,.72,.28,1)" }));
      }
    }
    if (!interactive || shown === before.shown) return;
    for (const program of programs) {
      const wells = [...table.querySelectorAll<HTMLElement>(`[data-well][data-program="${program}"]`)];
      const diff = (well: HTMLElement) => {
        const id = well.dataset.well!;
        return (shown[program][id]?.passes ?? 0) - (before.shown[program][id]?.passes ?? 0);
      };
      const source = wells.find(w => diff(w) === -1);
      const target = wells.find(w => diff(w) === 1);
      if (!source || !target) continue;
      const a = source.querySelector<HTMLElement>(".roster [data-filled=false]");
      const b = [...target.querySelectorAll<HTMLElement>(".roster [data-filled=true]")].at(-1);
      if (a && b) {
        const lost = a.getBoundingClientRect();
        const gained = b.getBoundingClientRect();
        fly(ghost(program, true), lost, gained);
        fly(ghost(program, false), gained, lost);
      }
    }
  }, [shown, showGroups, interactive]);

  function cancel() {
    const active = drag.current;
    if (!active) return;
    drag.current = null;
    active.target?.removeAttribute("data-hover");
    grid.current?.removeAttribute("data-drag");
    if (active.token) fly(active.token, active.token.getBoundingClientRect(), active.origin.getBoundingClientRect());
  }

  useLayoutEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") cancel(); };
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("keydown", escape);
      drag.current?.token?.remove();
      drag.current = null;
    };
  }, []);

  function start(event: PointerEvent<HTMLTableCellElement>, program: ProgramId, level: string) {
    if (event.button !== 0 || !event.isPrimary || busy || drag.current) return;
    suppressClick.current = false;
    const origin = (event.target as Element).closest<HTMLElement>("[data-filled=true],button[aria-pressed]");
    if (!origin || !onSwap) return;
    if (origin.matches(":disabled")) return;
    origin.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, origin, program, level, x: event.clientX, y: event.clientY };
  }

  function move(event: PointerEvent<HTMLTableElement>) {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    const x = event.clientX;
    const y = event.clientY;
    if (!active.token && Math.hypot(x - active.x, y - active.y) < 6) return;
    suppressClick.current = true;
    active.token ??= ghost(active.program, true);
    active.token.style.transform = `translate(${x}px,${y}px)`;
    event.currentTarget.dataset.drag = active.program;
    const next = destination(event.currentTarget, active, x, y);
    if (next !== active.target) {
      active.target?.removeAttribute("data-hover");
      active.target = next;
      next?.setAttribute("data-hover", "yes");
    }
  }

  function drop(event: PointerEvent<HTMLTableElement>) {
    const active = drag.current;
    if (!active || active.pointer !== event.pointerId) return;
    if (!active.token) { drag.current = null; return; }
    const target = destination(event.currentTarget, active, event.clientX, event.clientY);
    if (target && !busy && interactive) {
      active.token.remove();
      active.token = undefined;
      onSwap?.(active.program, active.level, target.dataset.well!);
    }
    cancel();
  }

  return (
    <table ref={grid} className="ledger" data-groups={showGroups ? "open" : "closed"}
      onPointerMove={move} onPointerUp={drop} onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onClickCapture={event => {
        if (suppressClick.current && event.detail > 0) {
          event.stopPropagation();
          suppressClick.current = false;
        }
      }}>
      <caption className="sr-only">{view.story.outlet}. Program A is {view.programs.A}. Program B is {view.programs.B}.</caption>
      <thead>
        <tr>
          <th scope="col">Group</th>
          {programs.map(program => (
            <th key={program} scope="col">{program === "A" ? "■" : "◆"} {view.programs[program].replace(/ arm$/, " group")} <small>({program})</small></th>
          ))}
        </tr>
      </thead>
      <tbody>
        {showGroups && view.levels.map(level => (
          <tr key={level.id}>
            <th scope="row">{level.label}</th>
            {programs.map(program => {
              const cell = shown[program][level.id];
              if (!cell) return <td key={program}>—</td>;
              const shape = program === "A" ? "square" : "diamond";
              const pressed = selection.kind === "pass" && selection.program === program && selection.levelId === level.id;
              const target = selection.kind === "pass" && selection.program === program && !pressed;
              const failed = cell.size - cell.passes;
              const label = `${view.programs[program]}, ${level.label}, ${shape}`;
              const plain = action.pass === "pass";
              const choosePass = () => pressed ? onClear() : onSelect({ program, levelId: level.id, kind: "pass" });
              const chooseFail = () => onSelect({ program, levelId: level.id, kind: "fail" });
              return (
                <td key={program} data-program={program} data-well={level.id} data-accept={failed ? "yes" : "no"}
                  data-pressed={pressed} onPointerDown={event => interactive && start(event, program, level.id)}>
                  <Rate cell={cell} noun={nouns?.pass} />
                  {interactive ? (
                    <>
                      <div className={cell.size > 40 ? "roster dense" : "roster"} aria-hidden="true"
                        onClick={event => {
                          if (busy) return;
                          const mark = (event.target as HTMLElement).dataset.filled;
                          if (mark === "true") choosePass();
                          if (mark === "false") chooseFail();
                        }}>
                        {Array.from({ length: cell.size }, (_, i) => <i key={i} data-filled={i < cell.passes} />)}
                      </div>
                      <div className={action.fail.length > 7 || action.pass.length > 7 ? "tokens long" : "tokens"}>
                        <button type="button" disabled={busy || cell.passes <= 0} aria-pressed={pressed}
                          aria-label={`Select ${plain ? "a pass" : action.pass}, ${label}, ${cell.passes} of ${cell.size}`}
                          onClick={choosePass}>
                          {program === "A" ? "■" : "◆"} {cell.passes} {action.pass}
                        </button>
                        <button type="button" disabled={busy || !failed} className={target && failed ? "target" : ""}
                          aria-label={`Select ${plain ? "a failure" : action.fail}, ${label}, ${plain ? plural(failed, "failure", "failures") : failed}`}
                          onClick={chooseFail}>
                          {program === "A" ? "□" : "◇"} {failed} {action.fail}
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <Bar cell={cell} />
                      {nouns && <small>{failed} {nouns.fail}</small>}
                    </>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
        <tr data-locked="yes">
          <th scope="row">Combined <small><Icon name="lock" /> Locked</small></th>
          {programs.map(program => (
            <td key={program} data-program={program}>
              <Rate cell={totals[program]} noun={nouns?.pass} />
              <Bar cell={totals[program]} />
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}
