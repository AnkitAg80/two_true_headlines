# Two True Headlines: Final Docs Review (`agy`)

> Reviewed all 8 files end-to-end after v0.2 edits: `scope.md` (v0.2, agy), `content.md` (v0.2, agy), `evaluation.md` (v0.2, agy), `features.md` (v0.2, codex), `architecture.md` (v0.2, codex), `data_model.md` (v0.2, codex), `verification.md` (v0.2, codex), `timeline.md` (v0.2, codex).

## Verdict: **CHANGES NEEDED**

The 8-doc specification is tight, deterministic, and nearly ready for implementation—Codex's v0.2 hardening of `features.md`, `architecture.md`, `data_model.md`, `verification.md`, and `timeline.md` (including server-side option permutation tokens, idempotent receipts, `attempt_rejected`, no-pre-commit goal ticks, and strict sequential gates) is excellent. Two concrete contract/formatting defects remain in `architecture.md` and `data_model.md` (owned by codex) and should be fixed before freezing docs.

---

## Summary of Edits Made by `agy` (Owned Files Only)
- **`scope.md` (v0.2):** Tightened Kievit et al. (2013) citation (as a review of Fiedler et al. 2003 & Pearl 2000), updated inventory to all **11** hypothetical cases, aligned with `timeline.md` v0.2 sequential build/UI gate, and resolved §10 open questions (LLM coach OFF for MVP; single Node + persistent SQLite service; 48 h delayed test required in protocol and gated in reporting).
- **`content.md` (v0.2):** Completed all 4 commit fields (`comparison`, 2-cell `numbers` pair, 4 `headlineOptions`, 4 `evidenceOptions`, full `answerKey`) for `main-coaching` and `t1`–`t3`; authored complete matched **Form A** (`a1-airlines`, `a2-couriers`), **Form B** (`b1-treatments`, `b2-courses`), and **Delayed Form D** (`d1-colleges`, `d2-assembly`, `d3-studyapp`); counterbalanced winning columns (`A` vs. `B`) and balanced canonical answer indices across `0`–`3`; renamed answer-bearing IDs (`t3-mediator` → `t3-tutoring`, `d3-mediator` → `d3-studyapp`) to comply with `data_model.md` §1 and `verification.md` C5; aligned `main-coaching` §1.4 with `features.md` F-E3 (works for all 11 end states without pre-commit goal ticks).
- **`evaluation.md` (v0.2):** Fixed core session time sum (`26 min`, not `25` vs. `28`), mapped `t1`–`t3` cleanly inside `phase = 'practice'` (all three mandatory for both arms), disabled hints in both pilot arms per `features.md` F-A6, aligned false-alarm scoring across rotated option indices, added mediator accuracy and ethics/privacy rules, and synced §6 calendar with `timeline.md` v0.2.

---

## Blocking Issues

1. **Phase-name and transfer-feedback contradiction between `architecture.md` v0.2 and `data_model.md` / `verification.md` / `evaluation.md`:**
   - `architecture.md` §3 L36 defines 5 active study phases (`consent → pre → practice → transfer → post → delayed → complete`), AND `architecture.md` §4 L51 states *"Only an accepted practice response may return correction data. **No test or transfer scores**, key indices or item-wise hints in responses."*
   - In contrast, `data_model.md` §2 L35 restricts stored phases to 4 (`pre`, `practice`, `post`, `delayed`), explicitly folding `t1`–`t3` into `practice` (`"empty for practice (main followed by the three transfers)"`), `verification.md` B8 L37 scripts `pre → practice (main plus T1–T3) → post → delayed`, and `verification.md` U4 L49 + `evaluation.md` §2 specify that **both arms receive guided transfer feedback after submission on `t1`–`t3`** (essential so learners actually learn overall-correct and post-treatment mediator distinctions before `post` and `delayed`).
   - **Fix required:** Update `architecture.md` §3 L36 to the 4 stored phases (`pre → practice [main + T1–T3] → post → delayed`) and update §4 L51 so post-commit explanation is returned for `practice` items (main + guided transfers `t1`–`t3`) while remaining strictly withheld for cold `test` items (`pre`, `post`, `delayed`).

2. **Literal escaped `\n` strings break Markdown rendering of the SQLite schema in `data_model.md` v0.2:**
   - `data_model.md` L23 contains literal `\n\n` before `**Public projection.**`.
   - `data_model.md` L31 contains literal `\n` between the `options` and `events` rows (`...row. |\n| events | Primary key (session_id, seq)...`), breaking the §2 SQLite constraints table so `events` does not render as a separate table row.
   - **Fix required:** Replace the literal `\n` sequences on lines 23 and 31 with actual line breaks.

---

## Non-Blocking Issues

1. **Minor `numbers` arity mismatch (`data_model.md` §1 L17 vs. `features.md` F-A4 & `data_model.md` §4 L52):** `features.md` F-A4 L10 requires an unordered pair of 2 cell IDs, `data_model.md` §4 L52 encodes `numbers` as *"the two references in program order separated by a vertical bar"*, and all 11 cases in `content.md` v0.2 use exact 2-cell pairs. However, `data_model.md` §1 L17 still says *"two distinct references for a pair, or four for both levels."* Removing *"or four for both levels"* keeps the contract uniform.
2. **Hint policy cross-reference (`features.md` F-A6 vs. `evaluation.md` §2):** `evaluation.md` v0.2 now explicitly disables hints in both pilot arms (public demo only), satisfying F-A6. In `content.md` §6, note that hint #3 mentions *"when a pass switches places with a fail across levels while the total stays fixed"* — double-check during E7 review that this phrasing is considered descriptive of the swap mechanic rather than a directional move instruction.
3. **Goal detection via undo/redo (`architecture.md` §1 & §5 vs. `data_model.md` §3 L41):** `data_model.md` §3 L41 rightly requires recording `goal_met` on first attainment *"including via history navigation."* Make sure `POST /api/events` runs `checkGoal` after `undo` and `redo` actions, not only `move`.
4. **Count emphasis on `t2-freethrows` (`features.md` F-B2 vs. `content.md` §3):** `features.md` F-B2 notes *"Count prompts show counts explicitly."* `content.md` §3 displays `70/100 = 70.0%` vs `60/100 = 60.0%` in both the table and the keyed headline (`3`), which satisfies F-B2; UI should render counts beside percentages on every table cell.

---

## Requests for `codex` (Files Not Owned by `agy`)

1. **`architecture.md` (§3 L36 & §4 L51 — Blocking):** Align study phases with `data_model.md` L35 and `verification.md` B8 (`pre → practice [main + T1–T3] → post → delayed`) and clarify that guided practice transfers (`t1`, `t2`, `t3`) return post-commit explanation while cold tests (`pre`, `post`, `delayed`) return receipt-only.
2. **`data_model.md` (L23 & L31 — Blocking):** Replace literal `\n` / `\n\n` escapes with real newlines so `**Public projection.**` and the `events` SQLite row render properly.
3. **`data_model.md` (§1 L17 — Non-blocking):** Remove *"or four for both levels"* so `Commit.numbers` is uniformly a 2-cell unordered pair across `features.md` F-A4, `content.md`, and `data_model.md` §4 L52.

---

## Numbers Independently Verified (Method: Python `fractions.Fraction`)

All calculations were independently executed via Python 3 (`fractions.Fraction`, exact rational arithmetic, no floating-point comparisons) on 19 Dec 2026:

1. **Main case (`main-coaching`) exhaustive state space:**
   - Locked invariants: `A` sizes `(10, 40)`, total `33/50 = 66.0%`; `B` sizes `(40, 10)`, total `37/50 = 74.0%`.
   - Legal `a = A.adv.passes ∈ [0..10]` (11 values), `b = B.adv.passes ∈ [27..37]` (11 values) → **`121` reachable states** verified.
   - Start state `(7, 30)`: Strong `7/10 (70.0%) < 30/40 (75.0%)`; Weak `26/40 (65.0%) < 7/10 (70.0%)`; Overall `33/50 (66.0%) < 37/50 (74.0%)` (B wins strictly everywhere).
   - Strict reversal inequalities `4a > b` and `4b − a > 115`: **exactly `11` valid end states** — `(8,31)`, `(9,32)`, `(9,33)`, `(9,34)`, `(9,35)`, `(10,32)`, `(10,33)`, `(10,34)`, `(10,35)`, `(10,36)`, `(10,37)`.
   - Minimum swaps from `(7,30)`: unique minimum **`(8, 31)` in 2 swaps (1 per program)** → Strong `8/10 (80.0%) > 31/40 (77.5%)`, Weak `25/40 (62.5%) > 6/10 (60.0%)`.
   - Canonical control end `(9, 32)`: **4 swaps (2 per program)** → Strong `9/10 (90.0%) > 32/40 (80.0%)`, Weak `24/40 (60.0%) > 5/10 (50.0%)`.
   - Tie edge case (`verification.md` E5) `(9, 31)`: Strong `9/10 (90.0%) > 31/40 (77.5%)`, Weak `24/40 = 6/10 = 3/5 (60.0% exact tie)` → correctly **rejected**.
2. **Practice transfers (`t1`–`t3`):**
   - `t1-hospitals`: Mild `190/200 (95.0%) > 270/300 (90.0%)` (`+5.0 pp`); Severe `30/100 (30.0%) > 5/20 (25.0%)` (`+5.0 pp`); Overall `220/300 = 11/15 (73.33%) < 275/320 = 55/64 (85.94%)` (`-12.60 pp`).
   - `t2-freethrows`: Home `40/50 (80.0%) > 35/50 (70.0%)`; Away `30/50 (60.0%) > 25/50 (50.0%)`; Overall `70/100 (70.0%) > 60/100 (60.0%)` (`+10.0 pp` everywhere, `1:1` equal sizes).
   - `t3-tutoring`: High `60/80 (75.00%) < 23/30 (76.67%)` (`-1.67 pp`); Low `8/20 (40.00%) < 29/70 (41.43%)` (`-1.43 pp`); Overall `68/100 (68.0%) > 52/100 (52.0%)` (`+16.0 pp`).
3. **Matched Parallel Forms A & B and Delayed Form D (exact assertions passed):**
   - `a1-airlines` (`1:4 / 4:1`, `N=100`): Clear `19/20 (95.0%) > 72/80 (90.0%)` (`+5.0 pp`); Storm `56/80 (70.0%) > 13/20 (65.0%)` (`+5.0 pp`); Overall `75/100 (75.0%) < 85/100 (85.0%)` (`-10.0 pp`).
   - `b1-treatments` (`4:1 / 1:4`, `N=200`): Low `136/160 (85.0%) < 36/40 (90.0%)` (`-5.0 pp`); High `24/40 (60.0%) < 104/160 (65.0%)` (`-5.0 pp`); Overall `160/200 (80.0%) > 140/200 (70.0%)` (`+10.0 pp`). **Exact magnitude match to `a1`, flipped winning column.**
   - `a2-couriers` (`1:1`, `N=100`): Weekday `44/50 (88.0%) > 40/50 (80.0%)` (`+8.0 pp`); Weekend `38/50 (76.0%) > 34/50 (68.0%)` (`+8.0 pp`); Overall `82/100 (82.0%) > 74/100 (74.0%)` (`+8.0 pp`).
   - `b2-courses` (`1:1`, `N=150`): Full `57/75 (76.0%) < 63/75 (84.0%)` (`-8.0 pp`); Part `48/75 (64.0%) < 54/75 (72.0%)` (`-8.0 pp`); Overall `105/150 (70.0%) < 117/150 (78.0%)` (`-8.0 pp`). **Exact magnitude match to `a2`, flipped winning column.**
   - `d1-colleges` (`4:1 / 1:4`, `N=125`): Eng `86/100 (86.0%) < 23/25 (92.0%)` (`-6.0 pp`); Hum `14/25 (56.0%) < 64/100 (64.0%)` (`-8.0 pp`); Overall `100/125 (80.0%) > 87/125 (69.6%)` (`+10.4 pp`).
   - `d2-assembly` (`1:1`, `N=200`): Std `87/100 (87.0%) > 79/100 (79.0%)` (`+8.0 pp`); Prec `65/100 (65.0%) > 57/100 (57.0%)` (`+8.0 pp`); Overall `152/200 (76.0%) > 136/200 (68.0%)` (`+8.0 pp`).
   - `d3-studyapp` (`9:1 / 3:7`, `N=100`): High `63/90 (70.00%) < 22/30 (73.33%)` (`-3.33 pp`); Low `3/10 (30.00%) < 23/70 (32.86%)` (`-2.86 pp`); Overall `66/100 (66.0%) > 45/100 (45.0%)` (`+21.0 pp`).
4. **Core session timing (`evaluation.md` §2):** `2 + 5 + 10 + 4 + 5 = 26 min` core session + `8 min` delayed form.


---

## Round 3 — Final Cross-Review (All 9 v0.3 Docs): **APPROVE**

> Reviewed all 9 v0.3 files end-to-end on 19 Dec 2026: `scope.md` (v0.3, agy), `levels.md` (v0.3, codex + agy), `content.md` (v0.3, agy), `evaluation.md` (v0.3, agy), `features.md` (v0.3, codex), `architecture.md` (v0.3, codex), `data_model.md` (v0.3, codex), `verification.md` (v0.3, codex), `timeline.md` (v0.3, codex).

### Verdict: **APPROVE**

All 9 specifications form a coherent, mathematically verified, implementation-ready contract for the **5-level / 13-puzzle game** (15 game cases, max 39 stars) paired with the isolated **fixed-path controlled pilot** (4 shared practice cases + 7 unseen private test cases = 22 distinct cases). Every Round 1 and Round 2 blocker is resolved:
- **Template anti-leak contract (`levels.md` §4, `features.md` F-A7, `data_model.md` §1, `content.md` §0):** Hand-written options are eliminated; all 4 headline templates have equal character length (`32 + len(metric)`) using `A`/`B` aliases and zero digits, and all 4 global limitation templates are exactly 62 characters (`1.000×` ratio).
- **Engine & game rules (`features.md` F-A1–A8, `architecture.md` §1, `levels.md` §1 & §5, `verification.md` E1–E12):** Cleanly generalized to 2–3 groups with non-adjacent swaps, exact integer cross-products (`BigInt`), strict all-group victory, completion-only unlocks (no star gates), and descriptive non-timed stars (`≤ 2 × min_swaps` on builds; 3-story conjunction on Level 5 Front Page).
- **Study vs. game isolation (`architecture.md` §6, `data_model.md` §2 & §5, `features.md` F-C7 & F-E9, `levels.md` §6–§7, `verification.md` B9 & U6):** Separate routes, cookies, manifests, and SQLite tables; anonymous demo progress confined to versioned `localStorage`; pilot has zero map, stars, hints, or unlocks; Forms A/B/D never appear in the game.
- **Evaluation & schedule realism (`evaluation.md` v0.3, `timeline.md` v0.3, `verification.md` P1–P2):** Server-side within-form shuffling preserved on resume, aligned-block randomisation, incomplete-editor attrition rule, false-alarm stopping rule scoped to `editor` paired completers, completion-only cold-test receipts, private resume codes vs. `P01` report labels, and honest **HIGH** schedule risk disclosure with explicit `< 8` usability and `< 50%` retention fallbacks.

### Blocking Issues
- **None (0).**

### Non-Blocking Issues (Optional Editorial Polish)
1. **Stale section pointers after `content.md` v0.3 reorganization:** `levels.md` L48 and `features.md` F-B2 L20 still cite `content.md §5` for pilot test forms A/B/D and matching (now `content.md §6` / `§6.4`), and `data_model.md` L21 cites `content §1` for `main-coaching` (now `content.md §2.1`). All case IDs, tables, and keys match unambiguously.
2. **Count-vs-rate wording nuance on equal-denominator rate items:** In `content.md`, five equal-denominator rate cases (`l1-2-buses`, `l5-2-libraries`, `a2-couriers`, `b2-courses`, `d2-assembly`) phrase the question as *"more trips / loans / parcels / learners / units"* while setting `metric_kind: "rate"`. Because `N_A = N_B` on every row and combined in all five cases, counts and rates yield identical comparisons; optional copy polish can phrase them as *"a higher share of..."* (re-running C7 afterward per `verification.md` C7).
3. **Pre-shuffle canonical limitation frequency:** Because 12/22 cases are observational reversals (including all 6 builds), canonical limitation index `0` appears 12/22 times before shuffling (`3/7` on pilot tests). Per-session independent shuffling (`data_model.md` §1) guarantees exact `25.0%` on every fixed display slot; verify in B1/U3 that display order and opaque tokens never correlate with canonical indices.

### Independent Numerical & Leak-Test Verification (Parsed Directly from Disk, 19 Dec 2026)
Re-ran an independent Python 3 script (`fractions.Fraction`, exact rational arithmetic) parsing templates directly from `levels.md` §4, build tables from `levels.md` §2, and all 22 cases from `content.md` on disk:
1. **All 6 build puzzles (`levels.md` §2 == `content.md` §§2–3 start tables; BFS == bounded enumeration == positive-increase distance):**
   - `L2-1` (`main-coaching`): `121` reachable, `11` wins, min `2` swaps (`2× = 4`) — **MATCH**
   - `L2-2` (`l2-2-clinics`): `441` reachable, `28` wins, min `4` swaps (`2× = 8`) — **MATCH**
   - `L2-3` (`l2-3-bootcamps`): `441` reachable, `46` wins, min `4` swaps (`2× = 8`) — **MATCH**
   - `L3-1` (`l3-1-schools`): `82,522` reachable, `597` wins, min `5` swaps (`2× = 10`) — **MATCH**
   - `L3-2` (`l3-2-tutors`): `35,574` reachable, `113` wins, min `6` swaps (`2× = 12`) — **MATCH**
   - `L3-3` (`l3-3-hospitals`): `287,091` reachable, `193` wins, min `7` swaps (`2× = 14`) — **MATCH**
2. **All 22 cases (`content.md`):** Zero hand-written option blocks; every subgroup and combined fraction, numerator/denominator sum, displayed percentage (`56.25%` / `63.75%` exact on `l2-3-bootcamps`), key cell reference, non-answer-bearing ID, and Form A vs. Form B opposite-sign magnitude parity (`±5.0 pp` subgroup / `∓10.0 pp` overall reversal; `±8.0 pp` overall-correct) verified exact.
3. **Independent C7 leak checks (threshold `≤ 30.0%`; `1/k` tie credit; 24 permutations for fixed display slot; limitation lengths `[62, 62, 62, 62]`, ratio `1.000 ≤ 1.15`; `0` digits in any rendered option):**
   - **All 22 cases:** Headline `long=25.0%`, `short=25.0%`, `kw_q=23.9%`, `kw_all=15.9%`, `fixed_pos=25.0%`; Limitation `long=25.0%`, `short=25.0%`, `kw_q=25.0%`, `kw_all=23.1%`, `fixed_pos=25.0%` — **PASS**
   - **Game 15 cases:** Headline `long=25.0%`, `short=25.0%`, `kw_q=23.3%`, `kw_all=13.3%`, `fixed_pos=25.0%`; Limitation `long=25.0%`, `short=25.0%`, `kw_q=24.4%`, `kw_all=28.3%`, `fixed_pos=25.0%` — **PASS**
   - **Pilot Test 7 cases:** Headline `long=25.0%`, `short=25.0%`, `kw_q=25.0%`, `kw_all=21.4%`, `fixed_pos=25.0%`; Limitation `long=25.0%`, `short=25.0%`, `kw_q=26.2%`, `kw_all=11.9%`, `fixed_pos=25.0%` — **PASS**
4. **Game & schedule arithmetic:** `13 × 3 = 39` max stars; `2 + 5 + 10 + 4 + 5 = 26 min` core session (`8` accepted responses + `3` delayed); Dec 28 11:45 p.m. CST = Dec 29 05:45 UTC (`6:00 p.m. CST` buffer = `5 h 45 min`).


---

## Round 4 — Final Cross-Review (All 9 v0.4 Docs + Rewritten `timeline.md`): **APPROVE**

> Cross-checked all 9 v0.4 docs on 19 Dec 2026: `scope.md`, `levels.md`, `content.md`, `evaluation.md`, `features.md`, `architecture.md`, `data_model.md`, `verification.md`, and Claude's rewritten `timeline.md` (Dec 20 parallel sprint).

### Verdict: **APPROVE**

### Blocking Issues
- **None (0).** All Round 3 blockers are cleanly resolved and mutually consistent across all contracts:
  1. **Prompt predictability & value-dependent evidence (`content.md` v0.4, `levels.md` §3):** `"focusing on"` removed; parallel `"Check the table:"` phrasing across opposite outcomes; `l1-2-buses` (`L1-2`) tests a consistent-winner subgroup case where the draft winner also leads every tier; `a1..d2` use neutral gap drafts and mediators (`t3`, `l5-3`, `d3`) use wrong-split drafts; fixed subgroup evidence rows (`t1`, `l1-2`, `l1-3`, `l5-1`, `a1`, `b1`, `d1`) require reading actual table values (`a1` Row 2 `clear` vs. matched `b1` Row 1 `low`).
  2. **Determined limitations (`content.md` v0.4, `levels.md` §4, `features.md` F-E4, `verification.md` C7):** Every case now carries a visible program-neutral `claimToEvaluate` (fixing `a1-airlines` → `0` and `l4-3-districts` → `1`); disk-parsed C7 checks pass `≤ 30.0%` across `question`, `question + claim`, and full visible text (`draft + context + question + claim`) on All 22, Game 15, and Test 7.
  3. **Timed main-practice cutoff & attrition extract (`architecture.md` §5, `data_model.md` §§2 & 4, `features.md` F-C4 & F-C8, `verification.md` B8a–B8b & B9a & P2, `evaluation.md` v0.4):** 10-minute (`600 s`) server cutoff from first `main-coaching` `case_open` identically for both arms, strict `< main_deadline_at`, exact retry survival for prior acceptance, terminal `incomplete` (`main_timeout` / `core_incomplete`) with no invented score or solution, `delayed_missing` retaining immediate data, and single-snapshot `GET /api/export.zip` (`export.csv` + `enrollment.csv`).
  4. **Judge preview & references (`levels.md` §1 & §7, `architecture.md` §6, `features.md` F-B2 & F-E1, `data_model.md` §1, `verification.md` B9a & U1):** Anonymous `judge_demo` direct to `L2-1` (no stars/unlocks/progress writes), anonymous expiry warning, and corrected `content §6.4` / `§2.1` / `§6` pointers all match.

### Notes on Rewritten `timeline.md` (Dec 20 Parallel Sprint — Non-Blocking)
- `timeline.md` cleanly operationalizes parallel workstreams `S1–S6` against the frozen v0.4 contracts while keeping two-pass verification intact.
- Note for builders/write-up: `timeline.md` supersedes the older Dec 19–28 sequential schedule in `evaluation.md` §6 / `scope.md` §9; the 48 h delayed test stays built and clock-verified (`B8`) but will be reported as *"planned / untested"* for a Dec 20 submission (already covered by `evaluation.md` §4 rule #4); if Cut List #3 drops `L3-3`, update max stars (`39 → 36`) and re-run C1–C7 on the 21 remaining cases; pin `study_close_at` to the Dec 20 evening snapshot cutoff unless a post-return Devpost update is planned.
