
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

## Backend (`server/`) — PASS 1 (2026-12-19, agy)

### Changes
- **`server/src/engine.ts`**: Switched to import the real `@tth/engine` workspace package directly (`applyMove`, `awardStars`, `checkGoal`, `HINTS`, `initialState`, `metrics`, `rates`, `renderOptions`, `replay`, `scoreCommit`, `selectHint`, `unlockedLevels`). Adapted `replay()` `undo`/`redo` from `Cells[]` to `State[]` and `selectHint()` IDs to `{ id, text } | null`.
- **Deleted `server/src/fallback-engine.ts`**.
- **Completed missing modules**:
  - `server/src/export.ts` — single SQLite `readTransaction` snapshot producing `export.csv` + `enrollment.csv` + `export.zip`, replaying events and re-scoring every response with `@tth/engine` (throws `500 export_integrity_error` on tampered scores/links/content version/orphan rows).
  - `server/src/game.ts` — coded game + anonymous demo + `judge_demo` (`L2-1` anonymous-only) handlers, separate SQLite tables vs in-memory `ctx.demo`, first star award preserved via `INSERT OR IGNORE`, Level 5 corrections/stars withheld until all 3 stories complete.
  - `server/src/app.ts` — Express 5 app with strict Zod `.strict()` schemas, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, same-origin POST enforcement, fixed-window rate limiter, 32 KB limit (`413`), malformed JSON (`400`), HttpOnly cookies, bearer-header-only admin auth (rejects query-string tokens), all study + game routes, optional static `web/dist` serving.
  - `server/src/index.ts` — barrel exports + Node entrypoint (`PORT` default `3001`, `TTH_DB_PATH` default `:memory:`).
- **Bug fixes in existing `server/src/`**:
  - `server/src/study.ts`: removed undefined `manifestPhaseCase(phase, caseId)` call in `buildSteps()`, widened `EventsRequest.actions` to `ParsedAction[]` (includes `move`).
  - `server/src/types.ts`: added `incomplete_at?: string;` to `NextInfo`.
  - `server/src/util.ts`: removed `readonly` from `HttpError.details`.
- **Tests written**: `server/tests/backend.test.ts` covering B1–B9a with real `fetch` against ephemeral `127.0.0.1:0`, real `@tth/engine`, real `content/cases` + `content/manifest.json`, and real `node:sqlite` (`:memory:` + temp disk DB with close/reopen restart checks).

### Test Harness Fixes During Run
- Wrapped `{ participant_code, ... }` payloads in `{ body: { ... } }` for `Client.req()`.
- Completed all 4 cores before advancing clock `+48h` once (avoids crossing `study_close_at` with 4×48h=8d advances).
- Updated B8 early-delayed assertion to match `study.ts` (`409 delayed_locked` while `waiting`; `403 case_not_current` for future case while `active`).
- Parenthesized B5 SQLite tamper query `AND (case_id = 'a1-airlines' OR case_id = 'b1-treatments')`.
- Fixed `findShortestSwaps` BFS key to read `s.cells.A[id]!.passes` / `size`.
- Guarded `close()` in test helper against double-close during `afterEach`.

### Verification Commands & Results
- `npx tsc --ignoreConfig --noEmit --target ES2022 --module ESNext --moduleResolution Bundler --strict --noUncheckedIndexedAccess --esModuleInterop --skipLibCheck --types node server/src/index.ts` → **exit 0** (`TSC_EXIT=0`).
- `npx vitest run server --pool=threads` → **exit 0** (`Test Files 1 passed (1)`, `Tests 6 passed (6)`, `7884ms`):
  - `B8 + B1 + B4`: full 10 core + 3 delayed across all 4 `(condition × form_order)` cells, `48h - 1ms` (`waiting`, `409 delayed_locked`) vs exact `48h` unlock, no key leaks, direct engine score parity on all 13 responses/session.
  - `B3 + B7`: declined consent creates no row (`403`), future practice case refused (`403`), SQLite disk restart preserves assignment/state/options, distinct seeds shuffle within-form order, admin bearer auth rejects missing/wrong/URL tokens, foreign session `403`.
  - `B4 + B6`: neutral retry on unmet build, malformed JSON (`400`), unknown fields / forged score (`400`), forged server events (`hint_shown`, `move_rejected`, `commit_submit`, `attempt_rejected` → `400`), oversized payload (`413`), cross-origin POST (`403`), idempotent retry vs altered-payload conflict (`409`), `409 case_open_required`.
  - `B8a + B8b`: `599,999ms` commit succeeds and exact retry survives expiry; `600,000ms` rejects & persists `main_timeout`; disconnected opened `main-coaching` derives `main_timeout` on export without client request; zero-response enrollment `active` before close → `core_incomplete` after close; missing delayed → `delayed_missing`.
  - `B5`: tampered SQLite score causes `GET /api/export.zip` to fail closed with `500 export_integrity_error`.
  - `B9 + B9a`: study cookie rejected on game routes (`401`), anonymous `judge_demo` allows `L2-1` only with no stars/DB rows, coded unlocks L1→L5 via real API + BFS solver, star preservation on poor replay, foreign coded run `403`, Level 5 3-story final withholds corrections/stars on stories 1 & 2, survives SQLite close/reopen mid-final, returns all 3 corrections + stars only on story 3, export contains zero game rows.
- Exact `engine/`, `content/`, `docs/`, `analysis/`, and root config untouched. No dependencies installed. No git commands run.

### Backend N1 + N2 Addendum (2026-12-19, agy)
- **N1 (`server/src/study.ts`)**: Added `overallOnlyCells()` + `redactGroupRows()`. For fixed test cases (`kase.kind === "test"`), until `breakdown_open` is logged for that case, `GET /api/cases/:id` (`public.table` and `state.cells`) AND `POST /api/events` (`receipt.state`) return `{ A: { overall: { passes, size } }, B: { overall: { passes, size } } }` only (zero group row IDs/counts leaked) plus `breakdown_opened: false`. Opening breakdown returns full group rows and `breakdown_opened: true` in both the event receipt and subsequent `GET /api/cases/:id` calls.
- **N2 (`server/src/study.ts` + `server/src/game.ts`)**: After exact idempotent receipt lookup and terminal `incomplete` check, re-filing an already-accepted `(phase, case_id)` / `case_id` with a new `request_id` is rejected with `409 already_accepted` returning `{ next, last_seq }` (study) / `{ status, next_case_id, last_seq }` (game). Also added `next` to `wrong_phase`/`wrong_case` `409` details in `study.ts`. Exact retry with the original `request_id` still returns `200` with the original receipt.
- **Test (`server/tests/backend.test.ts`)**: Added `N1 + N2` test verifying `case_open` + `GET /api/cases/:id` withhold group rows before `breakdown_open`, reveal them after `breakdown_open`, and refuse re-filing after SQLite close/reopen reload (`409 already_accepted` with `details.next.case_id` and `details.last_seq`, zero duplicate rows, original `request_id` retry still returns `200`).
- **Verification**:
  - `npx tsc --ignoreConfig --noEmit --target ES2022 --module ESNext --moduleResolution Bundler --strict --noUncheckedIndexedAccess --esModuleInterop --skipLibCheck --types node server/src/index.ts` → **exit 0**.
  - `npx vitest run server --pool=threads` → **exit 0** (`Test Files 1 passed (1)`, `Tests 7 passed (7)`, `8018ms`).

### Deploy Readiness (`server/` + `Dockerfile`, `render.yaml`, `.dockerignore`) (2026-12-19, agy)
- **Live web build (`VITE_API=live`)**: Verified `VITE_API=live npx vite build --config web/vite.config.ts` builds in `405ms` producing `web/dist/index.html`, `live-JRdy0byE.js` (1.21 kB), `index-Fmrqy3dC.js` (250 kB), `index-ogNiPKia.css` (1.82 kB) — zero `answerKey`, `solutions`, `createMockWorld`, `a1-airlines`, or `b1-treatments` strings.
- **Env config (`server/src/index.ts`, `context.ts`, `db.ts`, `app.ts`, `study.ts`)**:
  - `PORT` (default `3001`, binds `0.0.0.0`).
  - `DB_PATH` (fallback `TTH_DB_PATH`, default `:memory:`); `openDatabase()` now calls `mkdirSync(dirname(path), { recursive: true })` for non-memory paths.
  - `ADMIN_TOKEN` (fallback `TTH_ADMIN_TOKEN`).
  - `STUDY_OPEN` (`1`/`true`/`yes`/`on`): omitted/empty `participant_code` generates `anon-<randomToken(18)>`, stores only SHA-256 hash in SQLite, returns `participant_code` once so the visitor can resume; returning visitors resume by code; unknown non-empty typo codes return `401 invalid_code`; allowlisted invite codes work in both modes; `STUDY_OPEN=false` enforces strict allowlist (`400` empty, `401` unknown).
  - `WEB_DIST` (default `join(process.cwd(), "web", "dist")`) served same-origin by Express, with startup warning if absent.
  - `COOKIE_SECURE` (defaults `true` when `NODE_ENV=production`, overridable to `false` for local HTTP Docker).
- **Root deploy files**: Added `Dockerfile` (`node:24-slim`, fail-closed bundle leak check at build time, healthcheck on `/api/health`), `render.yaml` (single Docker web service, persistent disk at `/var/data`, `DB_PATH=/var/data/tth.sqlite`, `ADMIN_TOKEN` auto-generated, `STUDY_OPEN=false` default), and `.dockerignore`.
- **Tests (`server/tests/deploy.test.ts`)**: Verified `web/dist` leak scan + same-origin Express serving, `STUDY_OPEN=false` vs `STUDY_OPEN=true` (random code issuance, hash-only DB, resume, typo rejection, allowlist compatibility, declined consent `403`), and `DB_PATH`/`ADMIN_TOKEN`/`STUDY_OPEN` env wiring (incl. nested dir creation).
- **Commands for root `package.json`**:
  - `build`: `VITE_API=live vite build --config web/vite.config.ts`
  - `start`: `tsx server/src/index.ts`
- **Verification**:
  - `npx tsc --ignoreConfig --noEmit --target ES2022 --module ESNext --moduleResolution Bundler --strict --noUncheckedIndexedAccess --esModuleInterop --skipLibCheck --types node server/src/index.ts` → **exit 0**.
  - `npx vitest run server --pool=threads` → **exit 0** (`Test Files 2 passed (2)`, `Tests 10 passed (10)`, `8528ms`).
- Note spotted while scanning `web/dist`: the live UI calls `POST /api/game/sessions` with `{ action: "demo" | "start" | "resume" | "judge_demo", resume_code? }`, whereas `server/src/app.ts` expects `{ mode: "demo" | "coded", game_code? }` (left `web/src` untouched per scope; flag for integration pass).
- `engine/`, `content/`, `web/src`, and `package.json` untouched. No dependencies installed.

### Canonical Wire Contract Alignment (`web/src/types.ts` + `web/src/api/live.ts`) (2026-12-19, agy)
Aligned `server/` to match the UI's canonical wire contract verbatim without editing `web/`:
- **Shared serializer**: Added `server/src/wire.ts` (`overallOnlyCells`, `redactGroupRows`, `buildObjectiveText`, `makeWireCorrection`, `buildPublicCaseView`).
- **Every mismatch fixed**:
  1. **Consent version default (`server/src/content.ts`)**: Changed `"pilot-consent-v1"` → `"v0.4"` to match `CONSENT_VERSION` in `web/src/version.ts`.
  2. **`GET /api/sessions/:id/next` (`server/src/study.ts`, `server/src/types.ts`)**: Replaced partial/renamed fields (`reason`, `at`, `incomplete_at`, `return_url`, omitted optionals) with exact `NextView` (`status`, `phase`, `form_id`, `case_id`, `last_seq`, `available_at`, `main_deadline_at`, `terminal_reason`, `terminal_at`, using `null` when absent).
  3. **`GET /api/cases/:id` (`server/src/study.ts`, `server/src/wire.ts`)**: Replaced nested `{ phase, form_id, case_id, arm, public, state, options: { headline: [{token,text}], limitation: [{token,text}] }, can_edit, hints_enabled, worked_example }` with flat `PublicCaseView` (`id`, `kind`, `hypothetical`, `story`, `programs`, `levels`, `table`, `start`, `controlEnd`, `objective` string, `commit: { question, metric, metricKind, claimToEvaluate, headlineOptions: [{token,label}], evidenceOptions: [{token,label}], rows }`, `last_seq`, `interactive`, `hintsEnabled`, `breakdownStartsClosed`). Preserved N1 (`table` is overall-only for `test` cases until `breakdown_open`).
  4. **`POST /api/events` & `POST /api/game/runs/:id/events` (`server/src/study.ts`, `server/src/game.ts`)**: Replaced `{ last_seq, state: State, results }` with exact `EventResult` (`last_seq`, `state: Cells`, `rejected: { reason }[]`, `hint: { id, text } | null`, `main_deadline_at: string | null`). Preserved N1 redaction on `test` cases before `breakdown_open`.
  5. **`POST /api/responses` & `POST /api/game/runs/:id/responses` (`server/src/study.ts`, `server/src/game.ts`)**: Replaced `{ accepted, retry, feedback, completed }` with exact `ResponseResult` (`last_seq`, `outcome: "retry" | "accepted"`, `message`, `correction: Correction | null`, `corrections: Correction[] | null`, `stars: Stars | null`, `next_case_id: string | null`). `Correction` uses `{ case_id, original, submitted, headlines: [string, string], explanation }`. Preserved N2 (`409 already_accepted` with `next`/`next_case_id` + `last_seq`), study feedback boundaries (no score/key on tests or transfers; correction on `main-coaching` only), and Level 5 withheld corrections/stars until story 3.
  6. **`POST /api/game/sessions` (`server/src/app.ts`, `server/src/game.ts`, `server/src/context.ts`)**: Replaced `{ mode: "coded" | "demo", game_code? }` → `{ mode, player_id, game_code?, resumed }` with strict discriminated union `{ action: "start" } | { action: "resume", resume_code } | { action: "demo" } | { action: "judge_demo" }` → `{ player_id, mode: "coded" | "demo" | "judge_demo", resume_code: string | null }`. Unknown resume code returns `401 unknown_code`. Tracked `demo` vs `judge_demo` mode per in-memory session (`Map<string, "demo" | "judge_demo">`).
  7. **`GET /api/game/map` (`server/src/game.ts`)**: Replaced `{ content_version, mode, levels, unlocked_levels, progress, total_stars, max_stars, active_runs }` with exact `MapView` (`content_version`, `progress_source: "server" | "client"`, `levels[].puzzles[]` with `{ puzzle_id, title, locked, complete, stars, active }`, nulls when `progress_source === "client"`).
  8. **`POST /api/game/runs` & `GET /api/game/runs/:id` (`server/src/game.ts`)**: Replaced `{ run_id, puzzle_id, status, judge_demo, case_id, public, state, options, can_edit, hints_enabled }` with exact `RunView` (`run_id`, `puzzle_id`, `last_seq`, `story_index`, `story_count`, `case: PublicCaseView`). Enforced `judge_demo` strictly for `judge_demo` sessions on `L2-1` only (`403` otherwise; `stars: null`; zero SQLite progress rows).
- **Tests**:
  - Added `server/tests/contract_live.test.ts` importing `createLiveClient` directly from `web/src/api/live.ts` and `CONSENT_VERSION` from `web/src/version.ts`, wrapping `globalThis.fetch` with a cookie jar against an ephemeral server. Drives full coded game (`start` → `map` → `L1-1..L1-3` → SQLite restart → `resume` → `L2-1` build), `judge_demo`, and full study path (10 core + N1 redaction check + `waiting` + `48h` + 3 delayed + `complete`).
  - Updated `server/tests/backend.test.ts` and `server/tests/deploy.test.ts` assertions to canonical wire shapes and `"v0.4"`.
- **Verification**:
  - `npx tsc --ignoreConfig --noEmit --target ES2022 --module ESNext --moduleResolution Bundler --strict --noUncheckedIndexedAccess --esModuleInterop --skipLibCheck --types node server/src/index.ts` → **exit 0**.
  - `npx vitest run server --pool=threads` → **exit 0** (`Test Files 3 passed (3)`, `Tests 12 passed (12)`, `9.04s`): `deploy.test.ts` (3/3), `contract_live.test.ts` (2/2), `backend.test.ts` (7/7).
- `web/`, `engine/`, `content/`, `docs/`, `analysis/`, and `package.json` untouched.

### Persona Fixes: F-01, F-02, F-06, F-11 (`server/` + `content/`) (2026-12-19, agy)
- **F-01 (`server/src/app.ts`)**: `GET /api/health` now returns `{ ok: true, content_version, study_open: boolean }`. Verified `POST /api/sessions` with omitted/blank `participant_code` when `STUDY_OPEN=true` issues and returns random `participant_code` once (hash-only in SQLite).
- **F-02 (`server/src/study.ts`)**: `nextInfoFromDerived()` and `processEvents()` now return `main_deadline_at: null` whenever `step.is_main` is `false` (transfers, pre, post, delayed), while keeping `sessions.main_deadline_at` persisted for timeout derivation and export.
- **F-06 (`content/src/cases.ts` + regenerated `content/cases/*.json`)**: Added concise, plain-language `analysis.explanation` to all 15 game cases (`main-coaching`, `t1-hospitals`, `t2-freethrows`, `t3-tutoring`, `l1-2-buses`, `l1-3-shelters`, `l2-2-clinics`, `l2-3-bootcamps`, `l3-1-schools`, `l3-2-tutors`, `l3-3-hospitals`, `l4-3-districts`, `l5-1-batteries`, `l5-2-libraries`, `l5-3-reminders`). Left all 9 test cases (`a1..a3`, `b1..b3`, `d1..d3`) with NO `analysis.explanation` so zero answer-key words appear on test forms.
- **F-11 (`content/src/types.ts`, `content/src/cases.ts`, `server/src/types.ts`, `server/src/content.ts`, `server/src/wire.ts`)**: Added optional `story.outcomeNouns: { pass: string; fail: string }` on all 24 stories (e.g., `{ pass: "on time", fail: "late" }`, `{ pass: "survived", fail: "died" }`, `{ pass: "made", fail: "missed" }`) and passed it through `normalizeCase()`, `buildPublicCase()`, and `buildPublicCaseView()`. Field name for kiro (`web/`): `view.story.outcomeNouns?: { pass: string; fail: string }`.
- **Tests added**:
  - `server/tests/deploy.test.ts`: verifies `GET /api/health` returns `study_open: false` when closed and `study_open: true` when open.
  - `server/tests/contract_live.test.ts`: verifies `F-02` (`main_deadline_at` non-null only on `main-coaching`, `null` on pre/transfers/post/delayed in both `next` and `events`), `F-06` (all 15 game cases have `analysis.explanation` >20 chars, all 9 test cases have `undefined`, guided transfer returns explanation in `message`, test cases return fixed cold string), and `F-11` (`view.story.outcomeNouns` present on public view).
- **Verification**:
  - `npm run validate:content` → **exit 0** (`content ok: 24 cases, blind 0.2604166666666667`, all Round 3–5 gates pass).
  - `npx tsc --ignoreConfig --noEmit --target ES2022 --module ESNext --moduleResolution Bundler --strict --noUncheckedIndexedAccess --esModuleInterop --skipLibCheck --types node server/src/index.ts` → **exit 0**.
  - `npx vitest run content server --pool=threads` → **exit 0** (`Test Files 4 passed (4)`, `Tests 18 passed (18)`, `9.60s`).
- `web/`, `engine/`, `docs/`, `analysis/`, and `package.json` untouched.
