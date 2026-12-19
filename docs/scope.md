# Two True Headlines: Scope (DRAFT v0.4.2 — edited by agy)

> **OVERRIDE (19 Dec, user decision):** [timeline.md](timeline.md) v0.4 is authoritative. Everything is built in parallel and **submitted 20 Dec** (the user travels after that). The pilot is a same-day mini pilot (pre → practice → post), or a usability study if fewer than 8 people complete it. The 48h delayed form stays open after submission, and retention is reported as **untested** at submission.

> Status: v0.1 by Claude (19 Dec 2026); v0.2–v0.4 by agy (19 Dec 2026); v0.4.2 by agy (19 Dec 2026) — updated counts to 24 cases (15 game + 9 private tests, 3 per form A/B/D, 10 core + 3 delayed responses).
> Related: [levels.md](levels.md) · [features.md](features.md) · [architecture.md](architecture.md) · [data_model.md](data_model.md) · [content.md](content.md) · [evaluation.md](evaluation.md) · [verification.md](verification.md) · [timeline.md](timeline.md)

## 1. One-line pitch
A **5-level, 13-puzzle copy-desk learning game** in which learners spot hidden reversals (and verify when groups agree), **build 2- and 3-group Simpson's paradox reversals with their own hands** under locked totals, learn when **not** to split (honest totals, whole-population questions, and post-treatment mediators), and prove transfer on a 3-story Front Page challenge—paired with a controlled fixed-path pilot study.

## 2. Educational problem (rubric: 30%)
- **Beyond the right answer:** Students can compute every percentage accurately and still draw an unsupported conclusion—believing a combined rate when subgroups show the opposite, or reflexively splitting data even when the combined total is the right descriptive or causal answer.
- **Documented failure:** As reviewed in Kievit et al. (2013, *Frontiers in Psychology*, PMC3740239)—summarizing Fiedler et al. (2003)—participants frequently fail sound trivariate reasoning and rely on aggregate rates even when subgroup differences are made salient. The same review (citing Pearl 1999, 2000) emphasizes that conditioning on subgroups is *not* universally correct and depends on causal structure (confounder vs. post-treatment mediator).
- **Real-world relevance:** The exact trap recurs in college-readiness reports, medical comparisons, hiring/admissions summaries, journalism, and fluent AI-generated summaries that quote true numbers without checking group composition.
- **Core pedagogical hypothesis (tested in pilot):** Most lessons *display* a reversal passively. Our hypothesis is that **constructing** a counterexample under locked totals before committing to a headline and limitation will produce stronger transfer to unseen stories—without inducing blind "always split" false alarms—than an equal-time worked example. Our controlled pilot (`evaluation.md`) tests this hypothesis directly rather than assuming it.

## 3. Target users
- **Primary:** High-school seniors and first-year college students (introductory statistics / data literacy level).
- **Secondary:** Instructors running a 15–30 minute active-learning unit using the 5-level map.
- **Judges:** Must be able to play the main copy-desk puzzle directly in a browser in under 3 minutes with no statistics background and no account signup via the anonymous *"Try the main puzzle"* (`judge_demo`) preview (opens `L2-1` directly without altering campaign stars or unlocks).

## 4. Submission track and deliverables (deadline: 28 Dec 2026, 11:45 PM CST / 29 Dec, 12:45 AM EST)
Track: **App / Software Development** *(Devpost write-up is the only hard requirement; all other deliverables maximize the 25% Prototype Quality and 20% Evaluation scores)*.
1. Devpost write-up covering: educational problem, inspiration, solution, creation process, challenges, future plans, **honest prior-art comparison and exact novelty claim**, and **AI-tool disclosure**.
2. Public GitHub repository (with engine, content/leak validator, backend, and analysis script).
3. Live public prototype URL (playable 5-level game + direct *"Try the main puzzle"* judge preview without login; separate consented pilot entry path).
4. Demo video (~90 s – 3 min, clear even without audio).
5. Pilot results (with per-participant trajectories, attrition by arm and terminal reason from `enrollment.csv`, and pre-registered failure conditions), downgrading cleanly to usability-only if core completions `< 8`, or immediate-outcomes-only if core completions `≥ 8` but delayed returns `< 50%`.

## 5. In scope (MVP)
1. **Deterministic engine:** Pure TypeScript table state for **2 or 3 groups**, exact-fraction rate/count arithmetic, legal within-program swap moves across any distinct group pair, exhaustive goal checker, template renderer for headline & limitation options, deterministic 4-item commit grader, 3-star calculator (no clock points), level-unlock logic (completion-only, no star gate), rule-based hint selector, and event-log process metrics.
2. **Content pack (24 machine-validated hypothetical cases, zero hand-written option lists, visible `claimToEvaluate` on every limitation):**
   - **5-level game (13 puzzles / 15 cases, max 39 stars):**
     - Level 1 (*Spot it*, 3 fixed stories): `t1-hospitals` (reversal), `l1-2-buses` (consistent-winner subgroup), `l1-3-shelters` (reversal).
     - Level 2 (*Build it*, 3 two-group builds): `main-coaching` (min 2), `l2-2-clinics` (min 4), `l2-3-bootcamps` (min 4).
     - Level 3 (*Build it harder*, 3 three-group builds): `l3-1-schools` (min 5), `l3-2-tutors` (min 6), `l3-3-hospitals` (min 7).
     - Level 4 (*Don't split*, 3 fixed stories): `t2-freethrows` (overall count), `t3-tutoring` (mediator), `l4-3-districts` (unequal-size whole-population overall).
     - Level 5 (*Front page*, 1 three-story final, no hints): `l5-1-batteries`, `l5-2-libraries`, `l5-3-reminders`.
   - **Pilot-only unseen test forms (9 cases — 3 per form, never appear in the game):** Form A (`a1-airlines`, `a2-couriers`, `a3-trains`), Form B (`b1-treatments`, `b2-courses`, `b3-studios`), Delayed Form D (`d1-colleges`, `d2-assembly`, `d3-studyapp`).
3. **Backend:** Serves cases with keys/solutions/tags stripped and server-side shuffled opaque option tokens; manages counterbalanced pilot sessions (`editor` vs. `worked_example` × `A_B` vs. `B_A`), 10-minute main-practice cutoff with terminal `incomplete` status, append-only SQLite events/responses, idempotent receipts, and paired admin `export.zip` (`export.csv` + `enrollment.csv`); separately manages coded game progress/stars, anonymous demo runs (with expiry warning), and the anonymous `judge_demo` preview of `L2-1` (completely isolated from study data).
4. **Pilot tooling (headless, built before UI):** Fixed-path protocol (`L2-1` main + `L1-1`, `L4-1`, `L4-2` transfers; no map/stars/hints), equal-time `worked_example` control reusing `(7,30) → (9,32)`, 48-hour delayed test gate, frozen **consent wording** & return instructions, and TypeScript analysis script (`npm run analyze -- export.csv enrollment.csv`).
5. **UI (built LAST after engine, content, backend, and headless tooling pass verification):** Rendered **consent screen** and separate coded-game / anonymous-demo / judge-preview / consented-study entry paths, 5-level map & star display, copy desk with locked totals and 2/3-group swap interaction, collapsed-by-default group breakdown on fixed stories, template commit form with visible limitation claim, and post-commit front-page correction.

## 6. Out of scope (MVP)
- **Personal user accounts** (no usernames, passwords, emails, OAuth, or PII collection). Technical session cookies, opaque pre-issued invitation / game resume codes, and admin bearer authentication for `export.zip` *are* in scope (`architecture.md`, `features.md`).
- Teacher analytics dashboard (stretch only).
- Any LLM in the grading, option-generation, or verification path. *Ever.*
- Real student or institutional records. Every dataset is labelled **HYPOTHETICAL**.
- Native mobile apps (responsive browser web app only).
- Topics beyond aggregation reversals, valid combined comparisons (equal and unequal group sizes), and post-treatment mediators.

## 7. Design rules (non-negotiable)
1. **Learners build reversals in build puzzles (Levels 2–3 & `editor` arm).** Build puzzles start with B ahead in every group *and* combined; learners swap passes under locked totals until A leads every group while B still leads combined. Never hand over a pre-built reversal in build puzzles. *(The `worked_example` pilot control intentionally displays the canonical `(9,32)` endpoint as a static read-through to test the construction hypothesis.)*
2. **No worked-swap hint.** Hints (game Levels 2–3 only; disabled in both pilot arms and Level 5) pose Socratic questions about group sizes and base rates, never concrete swaps, directions, or target counts.
3. **Commit before feedback & template anti-leak discipline.** All four commit fields lock together before any reveal. Fixed tables start with group breakdowns collapsed behind a toggle so `opened_breakdown` measures spontaneous evidence-seeking. All options come from equal-length templates with zero numeric figures, every limitation item presents a visible `claimToEvaluate`, fixed subgroup evidence rows depend on actual table values, and all cases pass C7 blind-guess checks (`≤ 30%`) including full visible wording.
4. **Splitting is not always right (and subgroups don't always reverse).** Content includes consistent-winner subgroup probes (`L1-2`, `A3`, `B3`), equal-size honest overalls (`L4-1`, `L5-2`, `A2`, `B2`, `D2`), an unequal-size whole-population overall (`L4-3`), and post-treatment mediators (`L4-2`, `L5-3`, `D3`) where splitting breaks randomization.
5. **Deterministic judging.** Pure exact-fraction code alone decides move legality, goal completion, stars, unlocks, and commit scores.
6. **Everything is hypothetical** and visibly labelled **HYPOTHETICAL** on every screen.
7. **Honest prior art.** Explicitly cite **Brilliant.org** (Simpson's paradox wiki/puzzles), **Wolfram Demonstrations** (Heiner & Wagon 2020, including its pooled-rate-is-right case), the **Bristol/MEI** reversal worksheet, **Kievit et al. (2013)** (accurately cited as a review summarizing Fiedler et al. 2003 and Pearl 2000), and **MLQ.ai**. Limit our novelty claim strictly to the integrated loop: multi-level interactive counterexample construction (2–3 groups under locked totals) + template-hardened copy-desk commit before reveal + anti-overcorrection/mediator transfer.

## 8. Success criteria
| Area | Criterion |
|---|---|
| Engine | 100% of acceptance tests in `verification.md` (E1–E12) pass twice (author + independent reviewer) |
| Content | Validator passes on all 24 cases (15 game + 9 private tests, 3 per form A/B/D; C1–C7), including dual BFS/enumeration on all 6 builds, value-dependent evidence rows, visible limitation claims, and C7 blind-guess rules `≤ 30%` across question and full visible text |
| Backend | Scripted pilot (`pre → practice → post → delayed`, 10 core + 3 delayed accepted responses), 10-min main cutoff & expiry boundaries, `export.zip` snapshot consistency, `judge_demo`, and coded game/progress isolation pass twice (B1–B9a) |
| Pilot tooling | Headless two-arm protocol, control fixture, consent wording, and paired `export.csv` + `enrollment.csv` analysis match hand-scored fixtures twice (P1–P2) |
| UI | Unaided first-time main demo `≤ 5 min`, direct `judge_demo` walkthrough `< 3 min`, all 5 levels playable, keyboard-accessible, `HYPOTHETICAL` badge everywhere (U1–U6 twice) |
| Pilot (Core) | `≥ 8` participants complete `pre → practice → post` (10 core responses); if `< 8`, downgrade strictly to an honest usability report with zero learning-gain claims |
| Pilot (Delayed) | Built and clock-verified (`3` delayed responses at `≥ 48 h`); reported as *"planned / untested"* at the Dec 20 early submission snapshot ([timeline.md](timeline.md)), or reported if `≥ 8` core completions and `≥ 50%` delayed return before Devpost close |

## 9. Constraints and risks
| Risk | Mitigation |
|---|---|
| Compressed parallel sprint to Sun 20 Dec 2026 ([timeline.md](timeline.md)) | Run `S1–S4` in parallel against frozen v0.4 contracts with two verification passes per stream and two integrated passes before any pilot; follow the explicit cut list (`F-C6` → AI coach → `L3-3` → usability-only pilot) |
| Winter-break recruitment (Dec 19–28) | Recruit by **20 Dec** (over-recruit 12–14 for `≥ 8–12` completions) and pre-book conditional ≥ 48 h return times with completion buffer before `study_close_at` |
| Trial-and-error clicking or timeout during main build | Log moves/resets and enforce an equal 10-min server cutoff (`main_timeout`) in both arms; build completion earns 0 rubric points (scoring is on commit & unseen transfer); report attrition by arm and reason from `enrollment.csv` |
| Learner becomes blindly suspicious ("always split") | Include consistent-winner subgroup, honest overall, whole-population overall, and mediator cases; pre-registered false-alarm stopping rule within `editor` paired completers (`evaluation.md` §4) |
| Option-wording, prompt-cue, or position leaks | Fixed equal-length templates (`levels.md` §4) with zero digits, visible `claimToEvaluate`, value-dependent subgroup citations, parallel wording, server-side per-session shuffling, and automated C7 leak tests (`≤ 30%`) |

## 10. Resolved design decisions
1. **Optional LLM coach (F-E8): Off for MVP / pilot.** Template-generated deterministic options and reviewed Socratic hints eliminate API latency, key management, and leak-audit risk.
2. **Hosting: Single Node service (Render or Fly.io with persistent SQLite disk).** Serves both the static Vite/React bundle and the Express + SQLite API from one origin.
3. **48-hour delayed test: Required in protocol, gated separately from core sample in reporting.** Core completions `< 8` → usability report only (zero learning-gain claims). Core completions `≥ 8` with `< 50%` delayed return → immediate pre/post outcomes only, retention explicitly labelled untested.
4. **Game vs. pilot separation:** The 5-level game (13 puzzles, 15 cases, 39 stars, `localStorage` demo with expiry warning, anonymous `judge_demo` preview of `L2-1`, or coded server resume) is the public product; the controlled pilot runs the fixed 4-story practice path + 9 unseen private test cases (`3` per form A/B/D; `10` core + `3` delayed responses) with no map, stars, or hints (`levels.md` §6).
