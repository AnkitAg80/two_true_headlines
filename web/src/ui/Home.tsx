import { useState } from "react";
import { Icon } from "./Icon";
import { PressArt } from "./PressArt";

function FrontPage() {
  const [split, setSplit] = useState(false);
  return (
    <section className="edition" aria-label="Interactive example of pass rates">
      <div className="sheet">
        <div className="folio"><span>VOL. 01</span><strong>The Daily Ledger</strong><span>EDUCATION</span></div>
        <PressArt />
        <div aria-live="polite">
          <h3 key={String(split)}>{split ? "A leads in both groups" : "B leads on pass rate"}</h3>
          <div className="graph">
            {(split ? [[92, 78], [62, 48]] : [[68, 72]]).map((rates, group) => (
              <div key={group}>
                {split && <p>{group ? "Weaker start" : "Stronger start"}</p>}
                {rates.map((rate, i) => (
                  <div key={i} className={i ? "sample b" : "sample"}>
                    <strong>{i ? "◆" : "■"} {!split && "Centre "}{i ? "B" : "A"}</strong>
                    <div className="track"><i style={{ width: rate + "%" }} /></div>
                    <b>{rate}%</b>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="switch" role="group" aria-label="Compare pass rates">
          <button type="button" aria-pressed={!split} onClick={() => setSplit(false)}>Overall</button>
          <button type="button" aria-pressed={split} onClick={() => setSplit(true)}>By group</button>
        </div>
      </div>
      <span className="pencil" aria-hidden="true" />
      <p className="annotation">{split ? "B had more strong starters." : "Try splitting the groups"}</p>
    </section>
  );
}

export function Home({
  ready,
  onCoded,
  onDemo,
  onJudge,
  onStudy,
}: {
  ready: boolean;
  onCoded: () => void;
  onDemo: () => void;
  onJudge: () => void;
  onStudy: () => void;
}) {
  return (
    <>
      <div className="hero">
        <section className="lead">
          <p className="kicker">A data literacy game</p>
          <h2>Can a true number <em>tell a lie?
            <svg viewBox="0 0 300 20" aria-hidden="true">
              <path d="M3 16Q120-5 295 8Q165 4 55 18" />
            </svg>
          </em></h2>
          <p>You’re the editor. Two headlines tell different stories about the same numbers. Which one should go to print?</p>
          <div className="row">
            <div>
              <button type="button" className="primary" disabled={!ready} onClick={onDemo}>Start Learning <Icon name="arrow" /></button>
              <span className="duration">5 levels · 13 puzzles</span>
            </div>
            <div>
              <button type="button" disabled={!ready} onClick={onJudge}><Icon name="clock" /> Quick Demo</button>
              <span className="duration">3 min · No progress saved</span>
            </div>
          </div>
        </section>
        <FrontPage />
      </div>
      <section className="paths">
        <h2 className="kicker">More ways to play</h2>
        <div>
          {([
            ["ticket", "Play with a code", "Get a new code or resume on any device", onCoded],
            ["flask", "Join the study", "28 min now · 8 min in two days", onStudy],
          ] as const).map(([icon, title, detail, action]) => (
            <button type="button" key={icon} disabled={!ready} onClick={action}>
              <Icon name={icon} />
              <span><strong>{title}</strong>{detail}</span>
              <Icon name="arrow" />
            </button>
          ))}
        </div>
      </section>
      <footer>Two True Headlines <span>Simpson’s paradox · All data is fictional</span></footer>
    </>
  );
}
