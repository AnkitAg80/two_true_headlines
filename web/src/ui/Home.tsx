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
    <div className="stack">
      <section className="intro">
        <h2>Can a true number tell a lie?</h2>
        <p>
          Coaching Centre B advertises: <strong>"74% of our students pass. Centre A only gets 66%."</strong> So B is better, right?
        </p>
        <p>
          Not necessarily. Split the students into <em>strong</em> and <em>weak</em> at the start, and Centre A does better for
          <strong> both</strong> groups. B looks better overall only because most of its students were strong to begin with.
        </p>
        <p>
          Both headlines are true. This is called <strong>Simpson's paradox</strong>, and it hides in news, hospital rankings,
          college ads and AI summaries. In this game you play a newspaper editor who has to catch it before it goes to print.
        </p>
        <p className="muted">All numbers here are made up for practice (that's what the HYPOTHETICAL badge means).</p>
      </section>

      <section className="paths">
        <article>
          <h2>Quick try (3 minutes)</h2>
          <p>Jump straight to the main puzzle: build the paradox yourself by moving students between groups. Nothing is saved.</p>
          <button type="button" disabled={!ready} onClick={onJudge}>Try the main puzzle</button>
        </article>
        <article>
          <h2>Play all 5 levels</h2>
          <p>13 short puzzles, from spotting the trick to building it to knowing when <em>not</em> to split the numbers. Saved on this browser.</p>
          <button type="button" disabled={!ready} onClick={onDemo}>Play on this browser</button>
        </article>
        <article>
          <h2>Play on any device</h2>
          <p>Same game, but you get a code so you can continue later on another device.</p>
          <button type="button" disabled={!ready} onClick={onCoded}>Play with a code</button>
        </article>
        <article>
          <h2>Join the study</h2>
          <p>Help us test if it works: about 28 minutes now and an 8-minute check 2 days later. Anonymous.</p>
          <button type="button" disabled={!ready} onClick={onStudy}>Join the study</button>
        </article>
      </section>
    </div>
  );
}
