# Two True Headlines UI

## Design plan before implementation

Use combination 1, Crimson & Navy (Kurenai #9A2A2A, Kon #1B2A4E, Gofun #F4EEE0). Navy ink, a crimson editor's pencil and warm newsprint make the paper metaphor readable without relying on color. Use #FAF7EE as the lighter page, #545967 for secondary text and #B3332C for the main action. Calculated contrast on the light page is 13.18, 7.16 and 6.53 to 1 for navy, crimson and secondary text. White on the action is 6.13 to 1.

Use a bold high-contrast editorial serif (Playfair Display with Georgia fallback) with DM Sans, tabular figures and sparing monospace labels. Use original engraved-style line art, print rules and a hand-drawn underline. Keep the primary action distinct.

- Home pairs a one-question headline and quick start with a newspaper that readers can split by group. Separate the full game, saved-code and study entrances.
- Map groups assignments by level with locks, progress and stars. Keep code, consent and return screens to a single reading column.
- Desk keeps the changing table and locked totals beside the filing form, stacking on phones. Offer direct keyboard and tap selection, relevant target cues, undo and live count announcements. Show the start first in worked examples.
- Filing groups the four choices and shows completion without judging. Reveal the correction only after acceptance, and use receipt-only test screens.

Apply proximity, signifiers, progressive disclosure, error prevention, 44px targets, visible focus, change awareness and peak-end feedback. Use a short mask rise, a drawn underline and fast press and bar transitions. Reserve space and disable motion under reduced motion. Check desktop, narrow layouts, build privacy, types and behavior before handoff.

## Implementation and handoff

- Home and shell use Crimson & Navy, Playfair Display, DM Sans, a persistent hypothetical label, a native help dialog, an original school engraving and a pencil. The chart toggles between overall and group comparisons. It uses different fictional data from the puzzle to avoid revealing the finished table. The figures are consistent with one fifth of A and four fifths of B starting in the stronger group.
- The level map separates locked, available and completed stories, shows total progress, and preserves replay and star details. Code, consent and return pages use a single reading column, clear input labels, error notices and dedicated actions.
- The desk puts the controls inside the table. Square and diamond marks encode proportions. Count buttons move one pass and one failure at a time. The selection cue shows valid targets, not the winning move. Native keyboard controls, Escape, tap, undo and live count announcements support error recovery. Totals remain visible. Fixed tables open once.
- Filing puts the editor's question first. The progress count only tracks answered fields. A rejected build focuses the retry instructions. An accepted filing locks the form and focuses the receipt. Corrections compare the original and filed counts and retain earlier stories' rows. Tests get receipts only. Motion respects reduced motion.
- No new dependencies or wire changes. Updated the keyboard test to check both accessible names and compact count labels, separated the game star warning from preview hints, and added a regression for multi-story correction rows.

## Verification

- npx vitest run passed all 249 tests across 28 files in 27.85 seconds.
- npx tsc -p tsconfig.json --noEmit exited 0.
- npm run build passed in live mode, 39 modules. The scan of web/dist found zero files containing answerKey, solutions or createMockWorld.
- Connected to the user's isolated background Chrome. Checked mock screens at widths from 320 to 1440 CSS pixels. Fixed selected-tab contrast, chart overlap, a mobile label wrap and marks overflowing the table. Checked both fonts loaded, no horizontal overflow on the checked screens, and zero active animations under reduced motion.
- Exercised the chart, help and Escape, local map, closed then one-way breakdown, code and consent screens, keyboard swaps, unchanged totals, undo, redo, reset, hints, failed filing, retry, accepted filing, receipt focus and locked inputs. Verified three pre-test receipts per mock arm, no scores or corrections, and the worked table changing from 7/10 vs 30/40 to 9/10 vs 32/40 on steps two and three.
- Browser checks used the mock API and simulated widths in desktop Chrome. No physical phone, screen reader or real participant session was tested. Earlier stories without labels in the final response fall back to their own readable row IDs. The dedicated background Chrome instance was closed after checks. Vite remained available on http://127.0.0.1:5173/.

CODEX-UI: DONE

## v2 — The night desk

- Ink outlines, hard shadows, halftone, paper grain and mesh gradients frame hand-drawn SVG press and level illustrations. Home tells the paradox with a pinned chart, split bars, headline scramble, progress strip and pausable news ticker. Play opens the illustrated progression map. Quick try opens the build preview. Study remains at /#study.
- The desk uses shape-coded student wells, forgiving pointer drops, FLIP flights, count-up rates, click and keyboard controls, live announcements, optimistic previews with rollback, and a locked Combined row. Spot puzzles split the bars on a one-way reveal. Filing uses four steps, mobile sheets, a printed headline, impact pause, stamp, correction comparisons and star bursts. Native View Transitions enhance navigation where supported.
- No new dependencies. Gzipped production JS went from 87.39 to 95.13 kB including the live adapter. CSS went from 5.14 to 11.70 kB.
- Final root Vitest run passed 277/277 in 29 files, including two new swap preview checks. TypeScript passed with no errors. Live build passed. Zero files in web/dist matched answerKey, solutions or createMockWorld.
- Headless Chrome with the mock API at 360, 768 and 1440 px showed zero home page horizontal overflow. Normal motion pinned the chart. Reduced motion switched to static layout and zero active home animations at all three widths. Fixed tablet overflow from the rotated halftone disk and phone token labels breaking mid-word.
- Verified drag, keyboard and click exchanges, fixed totals, undo/redo/reset, hint and Escape, mobile filing, hidden goal until submission, correction receipt, map, one-way group reveal, three stars and Next puzzle. Direct #study loaded consent. Reduced-motion filing showed no active animations or visible confetti in isolated desktop and mobile checks.
- Limits include simulated widths, no physical touch device or screen reader, no sustained frame-rate measurement, and no live participant session. Closed the dedicated headless browser after checks. Mock Vite preview still responded on port 5173.

CODEX-UI-V2: DONE
