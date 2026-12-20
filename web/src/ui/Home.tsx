import { useEffect, useRef, useState } from "react";
import { LEVEL_ORDER, PUZZLES, isPuzzleUnlocked, parseDemoProgress } from "../unlock";
import { demoStorageKey } from "../version";
import { Icon } from "./Icon";
import { PressArt } from "./PressArt";
import "./home.css";

const reduce = "(prefers-reduced-motion: reduce)";

function Headline({ split }: { split: boolean }) {
  const title = split ? "A wins both groups" : "B leads overall";
  const print = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (matchMedia(reduce).matches) return;
    let step = 0;
    const type = setInterval(() => {
      step += 2;
      if (print.current) print.current.textContent = title.slice(0, step) +
        title.slice(step).replace(/\S/g, () => String.fromCharCode(65 + Math.floor(Math.random() * 26)));
      if (step >= title.length) clearInterval(type);
    }, 34);
    return () => clearInterval(type);
  }, [title]);
  return <h3 aria-label={title}><span ref={print} aria-hidden="true">{title}</span></h3>;
}

function NewsPress({ split, select }: { split: boolean; select: (split: boolean) => void }) {
  return (
    <section className="wire-print" aria-label="Example exam results"
      onPointerMove={e => {
        if (e.pointerType !== "mouse" || matchMedia(reduce).matches) return;
        const el = e.currentTarget;
        const box = el.getBoundingClientRect();
        const x = (e.clientX - box.left) / box.width;
        const y = (e.clientY - box.top) / box.height;
        el.style.setProperty("--tilt", `rotateY(${(x - .5) * 10}deg) rotateX(${(.5 - y) * 9}deg)`);
        el.style.setProperty("--light", `${100 * x}% ${100 * y}%`);
      }}
      onPointerLeave={e => {
        e.currentTarget.style.removeProperty("--tilt");
        e.currentTarget.style.removeProperty("--light");
      }}>
      <div className="wire-machine">
        <svg aria-hidden="true" viewBox="0 0 520 115" className="wire-roller" stroke="var(--ink)" strokeWidth="4">
          <path fill="#bd3831" d="M14 94V33Q14 12 35 12H485Q506 12 506 33V94Z"/>
          <path fill="#ffd05a" d="M14 43H506V71H14Z"/>
          <path strokeWidth="14" d="M1 74H519"/>
          <rect x="39" y="49" width="442" height="48" rx="7" fill="var(--ink)" />
          <path d="M55 55H465" stroke="#6a758f"/>
          {[32,488].map(x => <g key={x} transform={`translate(${x} 71)`}>
            <circle r="23" fill="#ffd05a"/>
            <g className="wire-gear">
              <path d="M-15 0H15M0-15V15M-10-10L10 10M10-10L-10 10"/>
              <circle r="6" fill="var(--sheet)"/>
            </g>
          </g>)}
          <path stroke="var(--sheet)" d="M34 27H160M360 27H486"/>
          <rect x="177" y="4" width="166" height="39" rx="5" fill="var(--ink)"/>
          <text x="260" y="30" textAnchor="middle" fontSize="17" fill="#fffdf6" stroke="none" fontFamily="monospace" fontWeight="bold" letterSpacing="2">NIGHT PRESS</text>
        </svg>
        <div className="wire-sheet">
          <div className="wire-folio"><small>No. 01</small>The Daily Ledger<small>EXAMS</small></div>
          <PressArt />
          <Headline split={split} />
          <p>Exam pass rates</p>
          <div className="wire-chart" aria-live="polite">
            {[["Stronger start",92,78],["Weaker start",62,48]].map(([group,a,b],index) => (
              <div className="wire-group" key={group} aria-hidden={index === 1 && !split}>
                <strong>{split ? group : "All students"}</strong>
                {(split ? [a,b] : [68,72]).map((rate,i) => (
                  <div className="wire-bar" key={i}>
                    <span>{i ? "◆ B" : "■ A"}</span>
                    <span className="wire-track"><i style={{transform: `scaleX(${Number(rate) / 100})`}} /></span>
                    <b>{rate}%</b>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className="wire-switch" role="group" aria-label="Compare pass rates">
            <button type="button" aria-pressed={!split} onClick={() => select(false)}>Overall</button>
            <button type="button" aria-pressed={split} onClick={() => select(true)}>By group</button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Editions({ onPlay, ready }: { onPlay: () => void; ready: boolean }) {
  const [completed] = useState(() => {
    try {
      return new Set(Object.keys(parseDemoProgress(localStorage.getItem(demoStorageKey())).progress));
    } catch {
      return new Set<string>();
    }
  });
  return (
    <section className="wire-editions">
      <h2>Your newsroom</h2>
      <p>{completed.size} of {PUZZLES.length} puzzles complete on this browser</p>
      <div>
        {LEVEL_ORDER.map(level => {
          const puzzles = PUZZLES.filter(p => p.level_id === level);
          const first = puzzles[0]!;
          const done = puzzles.filter(p => completed.has(p.puzzle_id)).length;
          const locked = !isPuzzleUnlocked(first.puzzle_id, completed);
          return (
            <article key={level} className={locked ? "" : "open"}>
              <span aria-hidden="true">0{level}</span>
              {locked ? <Icon name="lock"/> : <Icon name="paper"/>}
              <h3>{first.level_name}</h3>
              <p>{locked ? "Locked" : done === puzzles.length ? "Complete" : `${done} / ${puzzles.length} solved`}</p>
              <progress max={puzzles.length} value={done} aria-label={first.level_name}/>
            </article>
          );
        })}
      </div>
      <button type="button" className="primary map-link" disabled={!ready} onClick={onPlay}>Open the level map <Icon name="arrow" /></button>
    </section>
  );
}

export function Home({ ready, onCoded, onDemo, onJudge }: {
  ready: boolean;
  onCoded: () => void;
  onDemo: () => void;
  onJudge: () => void;
}) {
  const story = useRef<HTMLDivElement>(null);
  const [split, setSplit] = useState(false);
  useEffect(() => {
    const root = story.current!;
    const steps = [...root.querySelectorAll<HTMLElement>(".wire-step")];
    const motion = matchMedia(reduce);
    let frame = 0;
    let last = -1;
    let previousFeed = -1;
    function update() {
      frame = 0;
      const pivot = innerHeight * .58;
      const bounds = steps.map(el => el.getBoundingClientRect());
      const phase = Math.max(0, bounds.filter(box => box.top <= pivot).length - 1);
      const cut = bounds[2]!;
      const part = Math.min(1, Math.max(0, .5 + (pivot - cut.top) / (cut.height * .55)));
      const position = Math.min(1, Math.max(0, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)));
      if (!motion.matches && phase !== last) setSplit(phase >= 2);
      if (motion.matches) root.style.removeProperty("--feed");
      else if (part !== previousFeed) root.style.setProperty("--feed", String(part));
      previousFeed = part;
      root.style.setProperty("--read", String(position));
      steps.forEach((step,i) => step.classList.toggle("in-print", i <= phase || motion.matches));
      last = phase;
    }
    function queue() { if (!frame) frame = requestAnimationFrame(update); }
    update();
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    motion.addEventListener("change", queue);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
      motion.removeEventListener("change", queue);
    };
  }, []);
  return (
    <div className="wire" ref={story}>
      <div className="wire-progress" aria-hidden="true" />
      <div className="wire-story">
        <section className="wire-step wire-opening">
          <p className="wire-tag">The night shift · Data game · <span data-hypothetical="true" title="All figures are fictional">HYPOTHETICAL DATA</span></p>
          <h2><span>Can a true</span> <span>number</span> <em>tell a lie?</em></h2>
          <p><strong>You’re the editor.</strong> Two headlines tell different stories about the same numbers. Which one should go to print?</p>
          <div className="row">
            <button className="primary" type="button" disabled={!ready} onClick={onDemo}>Play <Icon name="arrow"/></button>
            <button type="button" disabled={!ready} onClick={onJudge}><Icon name="clock"/> Quick try (3 min)</button>
          </div>
          <button className="wire-code" type="button" disabled={!ready} onClick={onCoded}><Icon name="ticket"/> Play with a code</button>
          <p className="wire-scroll"><Icon name="arrow"/> Scroll to investigate</p>
        </section>
        <NewsPress split={split} select={value => {
          story.current?.style.setProperty("--feed", value ? "1" : "0");
          setSplit(value);
        }}/>
        <section className="wire-step">
          <p className="wire-tag">01 / Hold the press</p>
          <h2>B leads.<br/><em>But wait…</em></h2>
          <p>At Centre B, 72% of students passed. At A, only 68% did. But did the students start at the same level?</p>
          <p>Four in five students at B started strong. At A, only one in five did.</p>
        </section>
        <section className="wire-step">
          <p className="wire-tag">02 / Split the story</p>
          <h2>A wins <em>both groups.</em></h2>
          <p>Among strong starters, A led 92% to 78%. Among weaker starters, A led 62% to 48%.</p>
          <p>B’s overall rate was higher because more of its students started strong.</p>
        </section>
        <section className="wire-step">
          <p className="wire-tag">03 / The verdict</p>
          <h2>Both headlines <em>are true.</em></h2>
          <p>The winner can change when you combine groups. That’s Simpson’s paradox.</p>
          <h3>Can you catch it?</h3>
          <button type="button" className="primary" disabled={!ready} onClick={onDemo}>Play <Icon name="arrow"/></button>
        </section>
      </div>
      <Editions ready={ready} onPlay={onDemo} />
    </div>
  );
}
