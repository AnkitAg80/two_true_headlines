
## agy — content PASS 2 (19 Dec 2026, content v0.4.2)
Script: `pass2_content.py` (Python, `fractions.Fraction`, reads `content/cases/*.json` + `manifest.json` only; no TS, no engine). Command: `python pass2_content.py` → exit 0, "PASS 2 COMPLETE".

**Verdict: content data PASS.** Numbers, keys, builds, C7 all independently confirmed.
- Inventory: 24 files = 15 game + 9 private (3 per form A/B/D), no overlap, all `hypothetical`, no answer-bearing ids.
- Arithmetic and key truth: no ties anywhere; every keyed headline is true on its table and is the only true option matching the case scope; `numbers` = focal row (group scope) or both totals; claims never name a program; pattern labels match computed patterns. Issues: none.
- Builds (BFS per program x cross, strict wins): reach/wins/min = 121/11/2, 441/28/4, 441/46/4, 82522/597/5, 35574/113/6, 287091/193/7. All match JSON `min_swaps` and `analysis.build`. controlEnd (9,32) locks totals, A wins both groups.
- C7 (1/k ties, 24 permutations, all 24 / game 15 / private 9): max 26.0% headline, 25.0% limitation; private max 27.8%. Limitations all 62 chars, no digits. PASS.
- Form parity: a1/b1 (+5,+5,−10 vs −5,−5,+10), a2/b2 (±8 all), a3/b3 (−8,−8,−10 vs +8,+8,+10) are exact mirrors.

**Shortcut analysis (why round4/round5 score 7/9 headlines vs 2.25).** Not a validator bug and not a content error. Findings:
1. **Prompt text is type-coded (9/9).** The claim wording ("any single" / "cannot settle" / "cleaner causal check") gives scope 9/9, and the same phrase gives the keyed limitation 9/9. The question wording ("overall leader had more/fewer" vs "matching row"/"valid row") also gives scope 9/9.
2. **4 of 9 private items are overall-scope (a2, b2, d2, d3).** The pooled winner is the correct headline on all four by design. Any rule that reads scope from the text gets those 4.
3. **Group-scope items are 3 reversals (a1, b1, d1) + 2 same-winner (a3, b3).** "Reverse" scores 3/5 and "keep" scores 2/5. So the best possible scope-reading rule gets 4 + 3 = **7/9**, and the realistic floor is 6/9. The "above 1/4 chance" gate therefore cannot be met by any form with these item types. 7/9 is the structural ceiling, not a leak of the answer.
4. **Matched-probe gate holds:** on A1/A3/B1/B3 the reverse rule hits 2/4 and the keep rule hits 2/4 (gate ≤ 2). Round 5's "stands at"/84-vs-76 tells are gone.
5. **Remaining real weakness:** form D has only one group-scope item (d1, a reversal), so "reverse" is 1/1 there. Evidence-row rule "more→row1, fewer→row2" hits 3/5; the focal row is always the pooled leader's larger-or-smaller group, so it is value-dependent as intended.

**Recommendations (no edits made; content is grok-1's):**
- Re-specify the §43 hard gate: chance for a rule that reads scope from visible text is 1/2 on group-scope items and "pooled winner" (correct by design) on overall items. Gate per item type instead: (a) matched probes A1/A3/B1/B3 ≤ 2/4 for reverse and for keep (passes now); (b) group-scope headlines reverse-rule ≤ 3/5 (now 3/5, so passes at equality, not below).
- Optional, strengthens D: add a same-winner group probe to form D, or accept and state it.
- Write-up honesty: comparison and limitation scores measure reading the prompt (9/9 predictable); the discriminating evidence is headline + numbers on the reversal vs same-winner probes. Report those subscores as primary and keep the claim "instrument checks", not learning.


## agy — `analysis/` PASS 1 (19 Dec 2026, P2)

### Bugs fixed & additions in `analysis/`
1. **Runtime crash / TS2345 in `analysis/src/analyze.ts` (`meanMainSeconds`):** `summarizeArm` passed `(Frac | null)[]` into `meanOfNumbers` (expecting `(number | null)[]`), which failed strict `tsc` and would throw `TypeError: Cannot convert object to primitive value` on `BigInt(frac)`. Fixed to `meanFracs(participants.map((p) => p.mainSeconds).filter((v): v is Frac => v !== null))`.
2. **Primary outcome per `docs/evaluation.md` 19 Dec override:** Added subgroup-scope `headline + numbers` accuracy (`a1+a3` on Form A, `b1+b3` on Form B, `0–4` per form; `d1` delayed `0–2`) as `primaryOutcome: "subgroup_scope_headline_numbers"`. `noEditorAdvantage`, `editorMinusControlGain`, and `editorMinusControlGainCi95` now evaluate this primary outcome; reversal total-score comparison is kept as secondary (`noEditorReversalAdvantage`, `editorMinusControlReversalGain`, `editorMinusControlReversalGainCi95`). Added secondary scope-reading measure (`comparison + limitation` across all 3 form items, `0–6` per form).
3. **Enrollment integrity hardening:** Enforced `main_timeout` requires `incomplete_at === main_deadline_at`, and `active` after `post_done_at` requires `snapshot_at >= post_done_at + 48h`.
4. **Booking window update:** Updated `checkReturnBooking` default core duration from `26` to `28` minutes (10 core responses per `docs/evaluation.md` v0.4.1; optional `coreMinutes` parameter preserved).
5. **Added `analysis/src/index.ts`** matching `analysis/package.json` `"main": "src/index.ts"`.
6. **Added fixtures & P2 test suite:**
   - `analysis/fixtures/toy.csv` (52 accepted responses across 6 participants, all 4 cells `editor`/`worked_example` × `A_B`/`B_A`, OR false alarm on `S01` `b2`, reversed reference order `B.low|A.low` on `S01` `b1`, delayed non-returner `S02`, `main_timeout` incomplete `S03`, zero-response `core_incomplete` `S06`).
   - `analysis/fixtures/toy_enrollment.csv` (exact `docs/data_model.md` §4 columns).
   - `analysis/fixtures/toy_expected.json` (hand-computed exact-fraction expectations).
   - `analysis/tests/p2.test.ts` (7 tests covering exact toy match, constant-gain `[2, 2]` bootstrap CI, seeded determinism, CI contains true gain, 7 vs 8 completers, 3/8 vs 4/8 delayed return, exact 25 pp false-alarm rule scoped to editor arm, strict `> 40%` timing flag, empty denominators, 28-min booking check, and fail-closed integrity checks).

### Commands & verbatim output
- `npx tsc --ignoreConfig --noEmit --target ES2022 --module ESNext --moduleResolution Bundler --strict --noUncheckedIndexedAccess --esModuleInterop --skipLibCheck --types node analysis/src/index.ts analysis/src/analyze.ts analysis/src/bootstrap.ts analysis/src/csv.ts analysis/src/rational.ts analysis/src/types.ts` → **exit 0** (no errors).
- `npx vitest run analysis --pool=threads` → **exit 0**:
  ```text
  RUN  v5.1.2 C:/Users/ankit/Downloads/super_hackathon/constructEd/two-true-headlines
  ✓ analysis/tests/p2.test.ts (7 tests) 331ms
  Test Files  1 passed (1)
       Tests  7 passed (7)
  Duration  708ms
  ```
- `npm run analyze -- analysis/fixtures/toy.csv analysis/fixtures/toy_enrollment.csv` → **exit 0**:
  ```text
  - Enrolled sessions: 6 · Accepted responses: 52
  - Bootstrap: 10000 participant-level resamples per interval · base seed 20261220
  - Primary outcome: **subgroup_scope_headline_numbers** (a1+a3 / b1+b3, 0–4 per form)
  - Report mode: **usability_only**
  - Under-powered core sample (< 8 core completers): **true** (core completers: 4; delayed completers: 3)
  - Overall delayed return rate: 3/4 = 75.0% (3/4)
  - Delayed retention untested: **true**
  - No editor advantage — PRIMARY subgroup headline+numbers: **false** (editor − worked: 3 (3.0000))
  - Editor − worked PRIMARY gain 95% bootstrap CI: [2, 4] = [2.0000, 4.0000] (seed 20261232, 10000 resamples)
  - No editor advantage — secondary reversal total: **false** (editor − worked: 2 (2.0000))
  - Editor − worked secondary reversal gain 95% bootstrap CI: [1, 3] = [1.0000, 3.0000] (seed 20261222, 10000 resamples)
  - Learned blind suspicion: **true** (editor false-alarm delta: 1/2 (0.5000))
  - Time-on-task confound: **true** (slower arm: editor; ratio: 36/25 (1.4400))
  ```
- Exact `engine/` and `content/` untouched. No dependencies installed.
