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
      <p>Every count on this desk is made up. The badge above stays on every screen.</p>
      <section className="paths">
        <article>
          <h2>Play the game</h2>
          <p>Five levels, thirteen puzzles, a resume code you write down once. About a class period if you play it through.</p>
          <button type="button" disabled={!ready} onClick={onCoded}>Play with a resume code</button>
        </article>
        <article>
          <h2>On this browser</h2>
          <p>No code. Completed puzzles stay here. Unfinished ones disappear if the session expires.</p>
          <button type="button" disabled={!ready} onClick={onDemo}>Try on this browser</button>
        </article>
        <article>
          <h2>Main puzzle</h2>
          <p>Opens the coaching-centre desk directly. About three minutes. No account, no stars, nothing saved.</p>
          <button type="button" disabled={!ready} onClick={onJudge}>Try the main puzzle</button>
        </article>
        <article>
          <h2>Study</h2>
          <p>For an invitation code. About 28 minutes today, then an 8-minute form 48 hours later. Declining creates no record.</p>
          <button type="button" disabled={!ready} onClick={onStudy}>Enter the study</button>
        </article>
      </section>
    </div>
  );
}
