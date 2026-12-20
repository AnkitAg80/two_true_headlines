# UI Redesign v2: from "quiz platform" to a game people want to play (for codex)

## The problem
The user's verdict on v1: **"it looks like a simple quizzing platform: no graphics, no animation."** It is clean, but it doesn't feel like a game. v2 must feel like a **tactile, animated newsroom game**, the kind of thing a 16-year-old opens and keeps playing. Visual richness and motion are now the top priority, while clarity stays.

You did v1 (`logs/codex-ui.md`), so keep what works: the palette and fonts can evolve, and every accessibility and behaviour guarantee must stay.

Re-read `ideas/UI_ideas.md` and `ideas/skills/` (ux-principles, text-animations) and apply them. You have **full creative freedom** on art direction.

## Art direction (suggested; you may improve it)
**"The night desk of a newspaper, as a game."** Inked paper, halftone print, stamps, red editor's pencil, a press that rolls. Two centres, two shapes (■ A, ◆ B), always.
Bold and playful with a **neobrutalist** edge (thick ink borders, hard offset shadows on interactive things), sitting on rich **mesh-gradient / halftone / film-grain** backgrounds. Draw custom **SVG illustrations** (desk, press, stamps, newspaper sheets, student tokens), with no stock images.

## Techniques to use (chosen from the user's list of 85)
Use each where it serves understanding or delight. Don't sprinkle them randomly.

**Visual style:** Bento Grid (home + level map), Neobrutalism (buttons, cards, tokens), Mesh Gradient (hero/backgrounds), Halftone (print textures, illustrations, bars), Film Grain (subtle page texture overlay), Duotone (illustrations in palette colours).

**Lighting & texture:** Layered Shadows, Inner Shadow (recessed drop wells for groups), Glow Effect (goal achieved *after filing*, earned stars), Gradient Border (current/active puzzle card), Backdrop Blur (sheets/drawers over content), Spotlight Effect (hero chart under cursor).

**Animation:** Easing everywhere (no linear), Spring Animation (tokens, cards, stars), **FLIP Animation** (a student token physically flies from one group to the other on a swap: the core moment), Shared Element Transition (map card expands into the puzzle screen; headline card into the correction), Morphing (one overall bar morphs/splits into per-group bars when the breakdown opens), Staggered Animation (lists, table rows, map cards), Scale Animation, Fade/Slide In, Overshoot (star pop, stamp), **Hitstop + Impact Frame** (filing a story: a brief freeze, then a big "FILED" / "CORRECTION" rubber stamp slams down with a shake).

**Mouse:** Magnetic Button (main CTAs), 3D Tilt (level cards, hero newspaper), Hover Lift (all cards), Ripple Effect (buttons/tokens on press), Particle burst (confetti of tiny newspaper scraps on a 3-star finish).

**Scrolling (home page):** **Scrollytelling**: the home page tells the paradox as you scroll (overall bars → "but wait" → bars split → A wins both groups → "both headlines are true" → "Can you catch it?" CTA). Use Sticky Scroll (pinned chart while the text steps change), Scroll-driven Animation / Scroll Scrubbing (the bars split in step with scroll), Scroll Reveal, Scroll Progress (thin ink bar on top). On mobile, the level map may use Horizontal Scroll + Scroll Snap.

**Typography:** Kinetic Typography (hero headline), **Text Scramble** (the headline flipping from "B LEADS" to "A WINS BOTH GROUPS"), Typewriter Effect (wire-service text, the filed headline being printed), **Count-up Animation** (rates and fractions animate to new values after each swap), Text Reveal (masked heading entrances), Text Stroke (giant outlined level numbers), Text Marquee (a "breaking news" ticker on home, which must include the word HYPOTHETICAL), Variable Font Animation (optional, if the font supports it).

**Layout:** Hero Section, Asymmetric Layout (home), Split Screen (puzzle: data/tokens on one side, copy desk on the other; stacks on mobile), Sticky Navigation (slim top bar: home, level, stars, HYPOTHETICAL tag), Responsive Grid, Bottom Sheet (mobile: commit form, hints), Drawer (hints / how to play on desktop), Floating Action Button (mobile "File story").

**UX patterns:** **Drag and Drop** (drag a token onto another group to swap, with click/tap and keyboard as equal alternatives), Coyote Time (generous, forgiving drop zones; a near-miss drop still counts), Rubber Banding (a token dragged somewhere invalid springs back elastically), Undo Pattern (undo/redo swaps with a toast), Progressive Disclosure (one idea at a time; details on demand), Optimistic UI (a swap animates instantly while the server confirms; roll back with a gentle shake if rejected), Perceived Latency (skeleton states, never a blank screen).

**Deliberately not used:** neumorphism, claymorphism, liquid glass, chromatic aberration, glitch, custom cursor, cursor trail, infinite scroll, masonry, lightbox, command palette, autocomplete. They either fight the print style or hurt clarity.

## Screen goals
1. **Home:** a scrollytelling paradox story → one giant "Play" CTA → a bento of 5 levels with progress. Also "Quick try (3 min)". **Remove "Join the study" from home** (see rule S).
2. **Level map:** feels like a game progression, with a path or bento of illustrated level cards, locks, stars, the current level glowing, and tilt/hover.
3. **Spot-it puzzles (L1, L4, L5):** the table is a visual: bars made of halftone dots or student icons, not a plain HTML table. Opening the breakdown morphs the bar into group bars.
4. **Build puzzles (L2, L3):** students are tokens (■ for A, ◆ for B; pass = filled, fail = outlined) in group "wells". Drag/tap to swap, FLIP flight, count-up rates, totals visibly padlocked. **It must not reveal whether the goal is met before filing.**
5. **Commit / file:** feels like sending to print: the headline is typed onto a newspaper sheet, then a hitstop and stamp. Then the correction reveal: side-by-side "what you printed" vs "the honest page", with the reason animated step by step.
6. **Stars / complete:** springy star pops, a confetti of paper scraps on 3 stars, and a "Next puzzle" magnetic button.

## HARD RULES (unchanged from v1; tests enforce many)
1. Work only in `web/` (plus `logs/codex-ui.md`). Don't touch engine/content/server/analysis/sim/docs.
2. Keep the wire contract (`web/src/api/live.ts`, `web/src/types.ts`); optional UI-only fields are OK.
3. Never reveal "goal met" before the learner files.
4. On fixed/test puzzles, the breakdown starts closed and opening it is one-way, logging `breakdown_open` once.
5. The commit form locks after submit. Test forms show no score and no solution.
6. HYPOTHETICAL label visible on every screen.
7. No numbers or percentages inside answer options.
8. Accessibility: every drag action has keyboard + click/tap equivalents, visible focus, `aria-live` count announcements after swaps, A/B differ by shape (square vs diamond) not just colour, WCAG AA contrast, and **`prefers-reduced-motion` turns off all non-essential motion** (scrollytelling becomes static steps; no shake, confetti, scramble or parallax).
9. Worked-example arm: step 1 shows the start table, steps 2–3 the end table.
10. `npm run build` (live mode) must stay leak-free: `web/dist` must not contain `answerKey`, `solutions` or `createMockWorld`.
11. `npx vitest run` all green (currently 275/275) and `npx tsc -p tsconfig.json --noEmit` 0 errors. Update wording/structure tests only without weakening them; never delete behaviour tests.
12. **S (new): Study mode is hidden from Home only.** Keep the study components, routes and server calls working (reachable via a direct URL/hash such as `#study`) so the study tests still pass. Update any test that clicked the home study button to use the direct route.

## Dependencies
**Allowed:** `motion` (Framer Motion) for spring, layout/FLIP and shared-element transitions: `npm i motion -w web`. Prefer CSS / native APIs for everything else (CSS scroll-driven animations, View Transitions where it helps). Add nothing else without a strong reason, and log any addition.
Performance: animate only transform/opacity, 60 fps on a mid laptop, and keep the JS bundle reasonable (log the gzip size before/after).

## How to run
- `npm run dev:web` (mock API) → http://localhost:5173
- Real server: `npm run build`, then `.vitest\start-local.cmd` → http://localhost:8900
- Check at 360, 768 and 1440 px widths, and with reduced motion on.

## Report
Append a **v2** section to `logs/codex-ui.md` covering: the art direction, which techniques went where, dependency and bundle size, the test/tsc/build/leak results, and open issues. End with the line `CODEX-UI-V2: DONE`.
