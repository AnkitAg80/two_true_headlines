# UI Redesign Task (for codex)

The user says the current UI is bad and confusing. Your job is a full redesign of `web/` that is beautiful, interactive, responsive, and easy to understand. You have **full creative freedom**. Make it the best UI you can.

---

## STEP 1: Study the design references FIRST (before writing any code)
Read these properly, understand them, and follow them as your design rulebook:

1. `C:\Users\ankit\Downloads\super_hackathon\ideas\UI_ideas.md`: the UI ideas and principles. Read all of it.
2. `C:\Users\ankit\Downloads\super_hackathon\ideas\skills\`: read **every file** in `ux-principles/` and `text-animations/`. These are the UX policies and animation techniques you must apply.
3. `C:\Users\ankit\Downloads\super_hackathon\ideas\color_combinations_378.json`: 378 colour combinations. Choose ONE combination (or a coherent palette built from it) that fits a calm, smart, editorial "newsroom desk" learning game. Check text contrast (WCAG AA at minimum). Write which combination you picked, and why, in `logs/codex-ui.md`.

Before coding, write a short design plan in `logs/codex-ui.md` covering: the palette (with hex values), the fonts, the layout per screen, the interactions and animations, and which UX principles from the skills folder you are applying and where.

**Fonts:** use excellent fonts, for example a strong editorial serif or display face for headlines paired with a clean, highly readable sans for body and UI (Google Fonts via `<link>` in `web/index.html` is fine). Numbers in tables should use tabular figures.

---

## STEP 2: Understand the project

**Repo:** `C:\Users\ankit\Downloads\super_hackathon\constructEd\two-true-headlines` (a git repo; Claude commits).
**Hackathon:** ConstructEd 2026 (read `..\constructed_2026.md`). The theme is genuine understanding, not answer accuracy. Judges: an engineer (Docusign) and a knowledge-systems person (BMS).

**What the app is:** *Two True Headlines*, a learning game about **Simpson's paradox**.
- The example: Centre B advertises "74% pass vs A's 66%", but split students into strong and weak at entry and **A wins in both groups**. B only looks better because most of its students were strong to begin with. Both headlines are true.
- The learner plays a **newspaper copy editor** who must catch this before it prints.
- **5 levels, 13 puzzles** (see `docs/levels.md`):
  1. Spot it: read a table and decide if the overall number hides something (sometimes it's honest).
  2. Build it: **swap students** between groups (sizes and totals locked) until A wins every group while B still wins overall. This is the core interactive moment, so make it feel amazing.
  3. Build it harder: 3 groups.
  4. Don't split: cases where the overall number IS right.
  5. Front page: 3 new stories, no hints.
- After each puzzle, the learner **commits** a headline, the cited numbers, and a limitation. Then they see the correction.
- Stars (max 3): right call on the first try, no hints, looked at the breakdown / planned well. **Never for speed.**
- There is also a **study mode** (consent → pre-test → practice → post-test → delayed test 48h later) and a **judge quick-try** (main puzzle only).

**Read these for behaviour:** `docs/features.md` (section E is the UI), `docs/levels.md`, `docs/scope.md`, `docs/simulation.md`, `sim/results/personas.md` (real usability findings: read the friction points).

**Code you're redesigning:** `web/` (Vite + React + TypeScript). The main files are `web/src/ui/*.tsx`, `web/src/ui/styles.css`, `web/src/ui/copy.ts` and `web/index.html`. `web/src/api/live.ts` and `web/src/types.ts` are the wire contract with the server.

---

## STEP 3: Redesign: requirements

Goals: **crazy good looking, interactive, responsive, clear.** A 16-year-old should understand what to do within 10 seconds, without reading instructions.

Ideas you may use or replace:
- A home screen with a hero that *shows* the paradox visually and animates it (bars that flip when split).
- A level map that feels like a game progression (path or cards, locks, stars, progress).
- The build puzzle: students as tactile tokens you click, drag or keyboard-move between groups, with smooth animations. Bars and rates update live, and the totals visibly stay locked.
- A satisfying commit step and a clear "here's why" reveal afterwards.
- Micro-interactions, transitions and text animations from the skills folder, used tastefully.
- Mobile layout that works one-handed.

### HARD RULES (do not break; tests enforce many of them)
1. **Work only in `web/`.** Don't edit `engine/`, `content/`, `server/`, `analysis/`, `sim/` or `docs/` (except `logs/codex-ui.md`).
2. **Keep the wire contract.** Don't change request or response shapes in `web/src/api/live.ts` / `web/src/types.ts` (adding optional UI-only fields is OK).
3. **Never reveal "goal met" before the learner files/commits.** The goal check is shown only after filing.
4. **On fixed/test puzzles, the group breakdown starts closed.** Opening it is one-way and logs `breakdown_open` once.
5. **The commit form locks after submit.** Test forms (pre/post/delayed) show **no score and no solution**.
6. **A HYPOTHETICAL label is visible on every screen** (style it nicely).
7. **No percentages or numbers inside the answer options.**
8. **Accessibility:** keyboard-operable swaps, visible focus, `aria-live` announcement of new counts after a swap, colour-blind-safe (A and B also differ by **shape**: square vs diamond), `prefers-reduced-motion` respected, WCAG AA contrast.
9. The worked-example arm: step 1 shows the start table, steps 2–3 the end table.
10. **The production build must be live mode and leak-free:** `npm run build` (uses `--mode live`). `web/dist` must not contain `answerKey`, `solutions` or `createMockWorld`.
11. Keep all tests green: `npx vitest run` from the repo root (currently 248/248). If a test asserts old *wording* you deliberately changed, update the test to the new wording without weakening what it checks. Don't delete behaviour tests. `npx tsc -p tsconfig.json --noEmit` must be 0 errors.
12. Dependencies: prefer CSS and native APIs. If you truly need a package (e.g. an animation library), you may add it with `npm i <pkg> -w web` and note it in the log.

### How to run it and see it
- Dev with the mock API (fastest): `npm run dev:web` → http://localhost:5173
- Real server: `npm run build`, then run `.vitest\start-local.cmd` (serves on http://localhost:8900 with STUDY_OPEN=1).
- Check desktop and phone widths.

---

## STEP 4: Report
Append to `logs/codex-ui.md`: what you changed per screen, the palette and fonts, the UX principles applied, the test, tsc and build results, and any open issues. Your `hc send` back to the parent fails on this machine, so end the log with the line `CODEX-UI: DONE` when finished.
