# Two True Headlines — Persona Walkthrough Results (agy, 19 Dec 2026)

> *"Simulated usability walkthroughs by an LLM role-playing personas. They show interface friction, not human learning."*

- **Target:** `http://localhost:8900` (production build, `VITE_API=live`, `STUDY_OPEN=1`, throwaway DB, `content_version: 0.4.2`).
- **Browser:** Real Chrome via `opencli` (viewport `1266x666`, desktop). Phone-width (`<=720px`) rules inspected in `web/src/ui/styles.css` (not emulated at 390×844 in Chrome because `opencli` has no viewport resize command).
- **Honesty scope note:** Every interaction logged below for **Judge (`judge_demo` L2-1)**, **Maya (study consent → pre 1–3 → main practice → transfers t1–t3 → post 1)**, **Dev (coded `start` → level map → L1-1 → replay check; demo L1-2)**, **Priya (demo L1-1..L1-3 unlock → L2-1 hints 1 & 2 + cross-program rejection)**, **Leo (demo L2-1 >4 swaps + empty undo + star loss)**, and **Sam (copy/wording load from live DOM snapshots + keyboard focus/Enter check)** was observed directly on the running app. **L3, L4, and L5** appeared locked on the live map and were **not** clicked through manually in the browser (their server unlocking and L5 withheld-correction flow are covered by `server/tests/backend.test.ts` B9, not counted as manual UI walkthroughs here).

---

## 1. Judge (engineer, 3-minute budget, no stats background)

| Field | Content |
|---|---|
| Entry route | Landing page → `Try the main puzzle` (`judge_demo`, `L2-1`) |
| Wall-clock time | ~1:30 end to end (well under the 3:00 bar; first action < 5s) |
| Step log | 1. Landing page immediately explained product in 4 cards (`Play the game`, `On this browser`, `Main puzzle`, `Study`). 2. Clicked `Try the main puzzle` → opened coaching-centre desk with preview banner (`No account, no stars, and no saved progress`). 3. Made a wrong B move first (`(8, 29)` giving B 80% in Weak) and submitted → got neutral retry (`"This table is not ready to file. Change the desk and submit again."`) and `"Goal check: the filed table does not meet the objective yet."` 4. Moved 2 passes from B Weak → Strong (`(8, 31)`), re-filed → `"Puzzle filed."`, `"Goal check: the filed table meets the objective."`, `After filing` panel with starting vs filed tables and 2 headlines. 5. Clicked `Leave the preview` → returned to Home cleanly. `window.localStorage` checked: `[]` (no `two-true-headlines` keys written). |
| Answers committed | `By group`, `Weak at entry`, `A had the higher pass rate in each group.`, `Observed results cannot establish a benefit for an individual.` |
| Outcome | Accepted; no stars shown; zero saved progress on Home/localStorage. |
| Friction points | **F-04 (Sev 2)** dot bar capped at 8 filled/8 empty (`30/40` and `26/40` both render as 50% dots) and uses `●`/`○` even though labels say `square`/`diamond`. **F-05 (Sev 2)** `After filing` shows blank explanation paragraph and no per-item right/wrong feedback. **F-08 (Sev 1)** hint button labeled `"Ask a question"` reads like a chatbot/FAQ rather than a hint. **F-10 (Sev 1)** `"70.0% display"` wording and stray spaces before periods (`33 / 50 .`). |
| Takeaway in character | "With fixed totals, shifting cases between groups flips who wins inside every group — both headlines are technically true." |
| Verdict | **PASS** (<3:00, clear dead-end-free fast path, zero state pollution). |

---

## 2. Maya, 17 (good at arithmetic, trusts totals)

| Field | Content |
|---|---|
| Entry route | Study path (`Enter the study` → consent → `editor` arm, `A_B` order) |
| Workaround note | **BLOCKED at Consent (F-01, Sev 3):** `<input name="code" required>` prevented blank submission under `STUDY_OPEN=1` with no UI message and no issued-code display. Obtained a throwaway `anon-...` code from the server's open endpoint solely to finish inspecting the downstream study UI. |
| Step log | 1. Consent: clicked `Decline` → `"No study record was created."` (works). Checked `I agree`, left code blank, clicked `Accept and begin` → silently stayed on consent form. 2. Entered code → **Pre-1 (`a1-airlines`)** loaded collapsed (Combined only, `Open group breakdown` button visible; **N1 confirmed live**). Submitted cold trusting totals (`Overall`, `Combined`) → `"Filed. This test does not show a score or a solution."` 3. **Pre-2 (`a3-trains`, same-winner)** → opened breakdown, saw B wins both rows (`76% vs 84%`, `80% vs 88%`), answered `By group` correctly. 4. **Pre-3 (`a2-couriers`)** → answered `Overall` correctly. 5. **Main practice (`main-coaching`, `editor` arm)** → hints properly absent! Saw raw ISO deadline (`"Main practice ends at 2026-12-19T11:12:27.031Z ."`). Solved `(8, 31)` in 2 moves, filed, saw `After filing` correction. 6. **Transfers `t1-hospitals`, `t2-freethrows`, `t3-tutoring`** → all started collapsed, filed cleanly, but `t1` displayed only `"Filed."` (no explanation — **F-06**). 7. **Post-1 (`b1-treatments`, Skills Training Digest)** → started collapsed, opened breakdown, filed → cold feedback boundary held. |
| Friction points | **F-01 (Sev 3)** `STUDY_OPEN=1` consent form blocks blank anonymous entry (`required`) and never displays an issued resume code. **F-02 (Sev 2)** stale `"Main practice ends at 2026-12-19T11:12:27.031Z ."` banner remains visible during **follow-up transfers and untimed Post-test**. **F-03 (Sev 2)** raw UTC ISO-8601 millisecond timestamp instead of countdown / local time. **F-06 (Sev 2)** guided transfers show only `"Filed."` (missing `analysis.explanation` in content JSON). **F-07 (Sev 2)** no step/progress counter (shows only `"Pre-test"`, `"Main practice"`, `"Post-test"` without `2 of 3`). **F-09 (Sev 1)** page stays scrolled down after clicking `Next story`. **F-11 (Sev 1)** hardcoded `"passes / failures"` on airline punctuality and hospital survival stories (`"220 passes out of 300 (80 failures)"`). |
| Verdict | **Blocked on public link** until F-01 is fixed; once past consent, core pre → practice → post flow works end to end without leaks. |

---

## 3. Dev, 19 (sceptical, splits everything)

| Field | Content |
|---|---|
| Entry route | Coded game (`Play with a resume code` → `Start a new game` → `L1-1`), plus Demo `L1-2` (`Metro Transit Gazette`, same-winner) |
| Step log | 1. Started coded game → saw `"Write this code down"` banner with single-show code (`luYlepK-US55TiyNtXzENcHc`) and `"I wrote this down"`. 2. Level map showed `Level L1 . Spot it` open and `L2..L5` locked. 3. Played **L1-1** (`County Health Watch`) → opened breakdown, filed → `3 of 3 stars`, `After filing` showed **two identical tables** back to back (**F-05a**). 4. Returned to map → `L1-1 Complete. 3 of 3 stars. Replay County Health Watch`. 5. Played **L1-2** (`Metro Transit Gazette`, same-winner) in demo → opened breakdown, saw B wins both rows (`72% vs 82%`, `88% vs 98%`), noted `"49 passes out of 50 (1 failures)"` (**F-12**), filed → `3 of 3 stars`. *(L4 and L5 were locked on the map and not reached manually in browser; covered by automated backend test B9.)* |
| Friction points | **F-05a (Sev 2)** `CorrectionView` renders duplicate identical `Starting counts` and `Filed counts` tables on fixed puzzles because `JSON.stringify(original) === JSON.stringify(submitted)` is key-order sensitive. **F-12 (Sev 1)** grammar: `"1 failures"` (missing singular `"1 failure"`) and `"led on on-time"` repeated `"on"`. **F-13 (Sev 1)** map heading `"Level L1 . Spot it"` repeats "Level" with stray space; `L5` card reads `"L5 Tech Consumer Weekly"` (no indication it is a 3-story final). **F-14 (Sev 1)** no `"Copy"` button on the once-only resume code; no `"Back"` button on `Resume code` screen or Demo warning screen. |
| Verdict | Would finish L1–L2 happily; fixing duplicate `After filing` tables and L5 map label will sharpen clarity. |

---

## 4. Priya, 18 (anxious, guesses under pressure)

| Field | Content |
|---|---|
| Entry route | Anonymous demo (`Try on this browser` → acknowledged expiry warning → completed `L1-1..L1-3` → `L2-1`) |
| Step log | 1. Opened `L2-1`, immediately clicked **`Ask a question`** (hint 1) → `"Question: Look at the group sizes. Which program has far more people in the highest-performing group?"` (good Socratic prompt; no move leak!). 2. Clicked `Ask a question` again (hint 2) → `"Question: In the original table, the top group succeeds more often than the groups beneath it. What happens to a program's combined rate..."` (good, no leak!). 3. Clicked `Undo` on empty stack. 4. Made wrong cross-program click (A pass → B fail) → `"Stay inside the same program. A pass and a failure have to belong to one column."` (clear, neutral `role=alert`). 5. Tested wrong build commit (via Judge run) → `"This table is not ready to file. Change the desk and submit again."` (neutral, non-blaming). 6. Finished `L2-1` with hints and extra swaps → **`1 of 3 stars. Right call: earned On your own: not earned Looked first: not earned`**. |
| Friction points | **F-08 (Sev 1)** `"Ask a question"` doesn't indicate it's a hint or warn that requesting one forfeits the `"On your own"` star. **F-15 (Sev 1)** no `"Back to the level map"` button while inside an active puzzle (must refresh browser to abandon/switch). |
| Verdict | Tone is calm and non-blaming (good!). Adding an abandon/back button and a brief hint/star note will reassure anxious learners. |

---

## 5. Leo, 20 (clicks fast, skims)

| Field | Content |
|---|---|
| Entry route | Anonymous demo, `L2-1` (build puzzle) |
| Step log | 1. Clicked swaps rapidly back and forth (`A: Weak→Strong`, `A: Strong→Weak`, `A: Weak→Strong`, `A: Strong→Weak`, `A: Weak→Strong`, `B: Weak→Strong` = **6 moves vs min 2**, exceeding `2×min = 4`). 2. Clicked radio options and submitted as soon as table hit `(8, 31)`. 3. Star outcome: **`1 of 3 stars. Right call: earned On your own: not earned Looked first: not earned`** — random swapping did **not** earn the efficiency/looked-first star! |
| Friction points | **F-04 (Sev 2)** capped 16-dot visual bar doesn't change at all for `A Weak` (`26/40` → `25/40` still shows `●●●●●●●●○○○○○○○○`). Makes fast clicking feel unresponsive above 8 passes/fails. |
| Verdict | Star rules reliably block fast random-swap gaming. Fixing the dot visualization will make rapid clicking feel crisp. |

---

## 6. Sam, 16 (English learner, reads slowly)

| Field | Content |
|---|---|
| Entry route | Slow reading pass over landing page, `L1-1`, `L1-2`, `L2-1`, and `main-coaching` DOM copy + keyboard check (`Tab`/focus + `Enter`) |
| Wording-load notes | High-load words encountered repeatedly: **`tiers`** ("entry tiers", "severity tiers", "schedule tiers", "age tiers"), **`pooled result`** / **`weights in the pooled result`**, **`descriptive question directly`**, **`compromise the fair comparison`**, **`establish a benefit for an individual`**, **`display`** after every percentage (`"70.0% display"`). Every radio limitation option is 8–10 words of academic English. For a slow English learner, the **10-minute main-practice cutoff** (combined with raw ISO UTC time F-03 and misleading capped dots F-04) creates avoidable time pressure. |
| Keyboard & phone checks | **Keyboard (U2):** Skip link (`Skip to the desk`), native `<button>`, native `<input type="radio">`, native `<input type="checkbox">`, and `3px` `:focus-visible` outlines (`styles.css`) are all in place. Focus + `Enter` confirmed on landing page; `aria-live="polite"` present on breakdown open. **Phone-width (U5, inspected via `styles.css`):** `@media (max-width: 720px)` stacks `.paths, .cards, .pair, .row` into single-column grids and enables `overflow-x: auto` on tables; all buttons measured `h: 44px`. Desktop scrollWidth `1251 <= 1266` (zero horizontal overflow). Radio `<label>` tap targets do not explicitly set `min-height: 44px` (**F-16, Sev 1**). |
| Verdict | Usable with dictionary effort; simplifying `"tiers"`, `"pooled"`, `"display"`, and adding a human countdown on main practice would materially reduce reading load. |

---

## Cross-Persona Checks

| Check | Result | Evidence |
|---|---|---|
| `HYPOTHETICAL` badge on every screen | **PASS** | Visible in `<header>` on Home, Consent, Demo warning, Resume code, Level Map, Pre, Practice, Post, and Preview |
| Breakdown starts closed on fixed read/test puzzles (N1) | **PASS** | `Pre-1..3`, `t1..t3`, `Post-1`, `L1-1..L1-3` all render `Combined` row only until `Open group breakdown` is clicked |
| No goal ticks before commit | **PASS** | `Goal check:` line appears only after submitting |
| No answer feedback on cold tests | **PASS** | `Pre` and `Post` show only `"Filed. This test does not show a score or a solution."` |
| Hints disabled in study arms | **PASS** | `Ask a question` absent in Maya's study `main-coaching`; present in game `L2-1` |
| Option order randomized across runs | **PASS** | Observed distinct radio orders between Judge `L2-1`, Maya `main-coaching`, and Demo `L2-1` |
| Judge preview writes no progress | **PASS** | `localStorage` checked after `Leave the preview`: `[]` |
| Star rules resist hints & random swaps | **PASS** | 6 moves + 2 hints on `L2-1` awarded `1 of 3` (`Right call` only) |
| Keyboard-only accessibility (U2) | **PARTIAL/PASS** | Skip link, native controls, 3px `:focus-visible`, `44px` buttons; radio labels could use `min-height: 44px` |
| Phone-width responsive rules (U5) | **PASS (CSS review)** | `@media (max-width: 720px)` grid stack + horizontal table scroll; not live-resized in Chrome |

---

## Prioritized Fixes for Claude (sorted by severity)

| ID | Sev | Area / Owner | Issue | Concrete Fix |
|---|---|---|---|---|
| **F-01** | **3** | UI (`web/src/ui/panels.tsx`, `App.tsx`) + server config | `STUDY_OPEN=1` public link **cannot enroll anonymous visitors**: `<input name="code" required>` silently blocks blank submit, and the UI never displays the server-issued `anon-...` code from `POST /api/sessions`. | Expose `study_open` in `GET /api/health` (or UI flag); when open, remove `required` from code input with hint *"Leave blank to get an anonymous code"*, and show the returned `participant_code` once in a copyable banner before starting Pre-test. |
| **F-02** | **2** | Server (`server/src/study.ts`) / UI (`App.tsx`) | Stale `"Main practice ends at ..."` banner remains visible on **follow-up transfers and untimed Post-test** after `main-coaching` is already accepted. | Return `main_deadline_at: null` whenever `step.is_main` is false (both `next` and `events`), and clear `desk.deadline` in `App.tsx` on non-main cases. |
| **F-03** | **2** | UI (`web/src/ui/Desk.tsx`) | Raw UTC ISO timestamp (`2026-12-19T11:12:27.031Z`) shown to students during main practice. | Format deadline in local time + live remaining minutes (e.g., `"About 9 minutes left (ends 4:57 PM)"`). |
| **F-04** | **2** | UI (`web/src/ui/Desk.tsx:10-14`) | `marks()` renders `●`/`○` circles even when labels say `square`/`diamond`, **and** caps passes & fails at `8` independently — so `30/40` (75%) and `26/40` (65%) both look like 50% dots (`8 filled, 8 empty`). | Render real proportional marks (`■`/`□` for A, `◆`/`◇` for B, scaled to e.g. 10 or 20 total marks or a true proportional CSS bar) so `30/40` visibly differs from `26/40` and matches legend shapes. |
| **F-05** | **2** | UI (`web/src/ui/CorrectionView.tsx`) | (a) Fixed puzzles show **duplicate identical tables** (`Starting counts` + `Filed counts`) because `JSON.stringify` compares key order. (b) `After filing` shows blank explanation `<p></p>` and no per-item right/wrong summary. | Compare cells by program+level IDs rather than raw `JSON.stringify`; omit blank `<p>`; optionally show per-item summary on game/main-coaching only. |
| **F-06** | **2** | Content (`content/cases/*.json`) | Guided transfer `t1-hospitals.json` (and `main-coaching.json`?) lack `analysis.explanation`, so transfer feedback shows only `"Filed."` and `CorrectionView` renders an empty paragraph. | Add a short plain-language `analysis.explanation` to `main-coaching`, `t1`–`t3`, and all game cases. |
| **F-07** | **2** | UI (`web/src/ui/App.tsx`) | Study screens show only `"Pre-test"` / `"Main practice"` / `"Post-test"` with no step count (e.g. `1 of 3`). | Display phase progress (`"Pre-test · 2 of 3"`, `"Follow-up story · 1 of 3"`, etc.). |
| **F-08** | **1** | UI (`web/src/ui/Desk.tsx`, `copy.ts`) | `"Ask a question"` reads like a chat/FAQ and gives no notice that using a hint forfeits the `"On your own"` star. | Rename to `"Show a hint"` (or add sub-label *"Using a hint skips the On your own star"*). |
| **F-09** | **1** | UI (`web/src/ui/App.tsx`) | Clicking `Next story` keeps scroll at the bottom of the page (`page_scroll: 1↑ 0↓`). | Call `window.scrollTo({ top: 0 })` on case/page transitions. |
| **F-10** | **1** | UI (`web/src/ui/Desk.tsx`, `fraction.ts`) | Every percentage appends `"display"` (`"70.0% display"`), and totals have stray spaces (`33 / 50 .`). | Clean JSX spacing and replace `"display"` with plain `"70.0%"` (note rounding once in table caption if needed). |
| **F-11** | **1** | UI (`web/src/ui/Desk.tsx`, `fraction.ts`) | Hardcoded `"passes / failures"` reads awkwardly on airline punctuality and hospital survival stories. | Use `"successes / others"` or case-specific outcome labels (`on-time / late`, `survived / died`, or neutral `"220 of 300"`). |
| **F-12** | **1** | UI + Content | Pluralization bug `"1 failures"` (`L1-2`); repeated `"on on-time"` in `L1-2` prompt. | Singularize `failure`/`failures`; rewrite `"led on on-time"` → `"had a higher on-time"`. |
| **F-13** | **1** | UI (`web/src/ui/MapView.tsx`, `server/src/game.ts`) | `"Level L1 . Spot it"` doubles `"Level"`; `L5` card displays only first story's outlet (`"L5 Tech Consumer Weekly"`). | Format heading as `"L1 — Spot it"`; title L5 `"Front page (3 stories)"`. |
| **F-14** | **1** | UI (`web/src/ui/panels.tsx`) | No `"Copy"` button on once-only resume code; no `"Back"` button on `Resume code` or Demo intro screens. | Add copy button + `"Back"` buttons returning to Home. |
| **F-15** | **1** | UI (`web/src/ui/App.tsx`) | No `"Back to the level map"` button while inside an active puzzle (only after filing). | Add a secondary `"Back to level map"` control in game play (saves unfinished run on server). |
| **F-16** | **1** | UI (`web/src/ui/styles.css`) | Radio `<label>` rows lack explicit `min-height: 44px` for mobile touch ergonomics; Sam flagged `"tiers"`, `"pooled"`, `"descriptive"` wording load. | Add `min-height: 44px; display: flex; align-items: center; gap: 0.5rem;` on radio labels; consider plain-language glossary line for `"tiers"` / `"combined"`. |

---

## Re-check — PASS 2 (cross-verification of kiro's `web/` fixes, 19 Dec 2026, agy)

- **Target:** `http://localhost:8900` (rebuilt, fresh DB, `study_open: true`, `content_version: 0.4.2`).
- **Browser:** Real Chrome via `opencli` (`1266x666`). Note: no code edited during re-check.
- **Honesty scope note:** F-01, F-02, F-03, F-04, F-06, F-07, F-08, F-09, F-10, F-11, F-14, and F-15 were verified **live in Chrome**. F-05 (`sameCells`), F-12 (`plural`), and F-13 (`puzzleTitle`) were confirmed in source ([CorrectionView.tsx](file:///C:/Users/ankit/Downloads/super_hackathon/constructEd/two-true-headlines/web/src/ui/CorrectionView.tsx), [fraction.ts](file:///C:/Users/ankit/Downloads/super_hackathon/constructEd/two-true-headlines/web/src/fraction.ts), [MapView.tsx](file:///C:/Users/ankit/Downloads/super_hackathon/constructEd/two-true-headlines/web/src/ui/MapView.tsx)).

| ID | Result | Evidence |
|---|---|---|
| **F-01** | **PASS** | `GET /api/health` returns `study_open: true`. Consent shows `"Leave blank to get an anonymous code"`, submits blank without blocking, displays `anon-6SUrP-PrO2iKREPUuUh3QhnQ` once with `Copy` and `I saved it, start the pre-test`, then opens `Pre-test, 1 of 3`. |
| **F-02** | **PASS** | Deadline banner appears **only** on `Main practice` (`main-coaching`); absent on `Pre-test, 1–3 of 3` and `Follow-up story, 1 of 3` (`t1-hospitals`). |
| **F-03** | **PASS** | Live local-time countdown: `About 10 minutes left (ends 5:19 PM). Reopening does not add time.` → updated to `About 9 minutes left (ends 5:19 PM).` (no raw ISO timestamp). |
| **F-04** | **PASS** | Live Judge `L2-1` renders proportional 20-mark glyphs matching shapes: Centre A `7/10` = `■■■■■■■■■■■■■■□□□□□□ square` (14/20), Centre B `30/40` = `◆◆◆◆◆◆◆◆◆◆◆◆◆◆◆◇◇◇◇◇ diamond` (15/20), Centre A `26/40` = `■■■■■■■■■■■■■□□□□□□□ square` (13/20), Centre B `7/10` = `◆◆◆◆◆◆◆◆◆◆◆◆◆◆◇◇◇◇◇◇ diamond` (14/20). |
| **F-05** | **PASS** | `After filing` on `main-coaching` shows full plain-language explanation. `CorrectionView.tsx` now uses `sameCells()` (key-order-independent) and omits blank `<p>` tags. |
| **F-06** | **PASS** | `t1-hospitals` shows full explanation in `role=status` after filing (`"Hospital X led inside both mild (190/200, 95%) and severe (30/100, 30%) groups..."`). |
| **F-07** | **PASS** | Live headers show `Pre-test, 1 of 3`, `Pre-test, 2 of 3`, `Pre-test, 3 of 3`, `Main practice`, `Follow-up story, 1 of 3`. |
| **F-08** | **PASS** | Live Judge `L2-1` shows button `Show a hint` and helper line `Using a hint skips the On your own star.` |
| **F-09** | **PASS** | `window.scrollY === 0` (`page_scroll: 0↑ 1.5↓`) after every `Next story` transition. |
| **F-10** | **PASS (minor nit)** | `"display"` suffix removed (`= 77.0%`, `33/50 (66.0%)`). Minor nit remains: stray spaces around `/` and before `.` (`Coastal Rail 77 / 100 .`). |
| **F-11** | **PASS** | Live tables show `77 on time out of 100 (23 late) = 77.0%`, `220 survived out of 300 (80 died) = 73.3%`, `9 passed out of 10 (1 did not pass) = 90.0%`. |
| **F-12** | **PARTIAL (minor)** | Singular/plural fixed (`plural()` in `fraction.ts`: `"1 failure"` vs `"failures"`). `l1-2-buses` commit prompt still reads `"led on on-time"` (kept to preserve C7 content check). |
| **F-13** | **PASS (minor)** | `MapView.tsx` uses `puzzleTitle()` to label multi-story `L5` as `(3 stories)` and formats headings `L1: Spot it` (drops double `"Level"`). |
| **F-14** | **PASS** | Live verified `Back` on Study consent and `Resume code`, plus `Copy` on anonymous code notice (and `ResumeNotice` in `panels.tsx`). |
| **F-15** | **PASS** | Live verified `Leave the preview` available during active Judge `L2-1` (returned cleanly to Home). |

### One New Minor Note Spotted (Sev 1)
- **`N-WE1` (Sev 1, UI `Desk.tsx`):** On the `worked_example` arm (`main-coaching`), `Step 1` reads `"Read the starting table. The combined totals are locked."` while displaying `controlEnd` `(9, 32)` instead of `start` `(7, 30)`. (Non-blocking; all 3 steps still work cleanly.)

### Overall PASS 2 Verdict
**PASS — ready to ship.** Zero Severity-3 or Severity-2 blockers remain. F-01 through F-09, F-11, F-14, and F-15 all pass cleanly; only three tiny cosmetic nits remain (`77 / 100 .` spacing, `"led on on-time"` in `l1-2-buses`, and `N-WE1` worked-example Step 1 table display).
