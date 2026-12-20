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
