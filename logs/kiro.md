# Kiro log (replacing codex on sim/)

## Review of sim pass 1, 19 Dec 2026

Re-ran 'npx vitest run sim --pool=threads': 2 files, 8 tests passed (codex log says 6; README/http test has grown since). 'npx tsc -p sim': exit 0. Read strategy.ts and run.ts: exact BigInt fractions, no floats in decisions, isolated-server guards present, no defects found. Note: sim/results/strategy_bots.md does not exist yet (written only by 'npm run sim' against a real server). Waiting for engine pass 1 signal.

## Content pass 2: d1-colleges display-order swap (own PowerShell check, no content/scripts reuse)

- d1 numbers: A 14/25 hum + 86/100 eng = 100/125 = 80.0%; B 64/100 + 23/25 = 87/125 = 69.6%. Draft headline matches. Within rows: hum 56% vs 64% (B), eng 86% vs 92% (B). B wins both rows, A wins overall: a valid reversal, exact cross-multiplication.
- d1 key: by_level, A.hum/B.hum, headline 3, limitation 0. Prompt 'overall leader (A) had fewer graduates': hum 25 < eng 100, so hum is unique and correct. Headline 3 matches the convention in the other subgroup cases (within-B -> 3: b1, a3, d1; within-A -> 2: a1, b3). Limitation 0 matches individual_observational.
- Row-position cue on the five subgroup private items (leader's row by the prompt word; position in levels order): a1 more->clear row2; a3 more->local row2; b1 more->low row1; b3 more->evening row1; d1 fewer->hum row1.
  - Rule 'more -> row1' on the four 'more' items: 2/4 (50%). Rule 'more -> row2': 2/4 (50%). Neither beats 1/2.
  - Rule 'fewer -> row k': d1 is the only 'fewer' item, so any rule scores 0/1 or 1/1. That cannot be balanced with one item. A rule 'fewer -> row1' (= the inverse of 'more -> row2' for a 2-row table, i.e. 'pick the other row from the larger') scores 3/5 (60%) combined with 'more->row2': a1,a3,d1 hit, b1,b3 miss.
  - Position-only rule 'always row1' = 3/5 (b1,b3,d1); 'always row2' = 2/5.
  - Verdict: no more/fewer rule beats chance on the four 'more' items. On all five, the best fixed rules reach 3/5 vs expected 2.5/5, one item over chance, which is the minimum possible imbalance for an odd count. It is not a usable cue (p of >=3/5 by guessing = 0.5). Optional: flip one 'more' item (e.g. b3 focal to row2) to remove even that, but the swap already does what was asked.
  - Caveat: I checked only these five subgroup private items, not the full 24 cases.

## Engine PASS 2, 19 Dec 2026 (kiro)

Re-ran `npx vitest run engine --pool=threads`: 11 files, 67/67 passed. `npx tsc -p engine` is now clean (grok-1's fix landed), `npx tsc -p sim` clean.

Independent check: `sim/tests/engine_pass2.test.ts` (55 tests, all pass, ~47 s) and `sim/tests/engine_pass2_proto.test.ts` (1 test, FAILS, see finding). Own BigInt arithmetic, own enumerators, hand-typed tables from docs/levels.md; no engine fixtures. Run: `npx vitest run sim/tests/engine_pass2 --pool=threads`.

- E1: 31/40<8/10, 33/50<37/50, MAX_SAFE_INTEGER cross-products, 20k-pair fuzz vs BigInt, bad fractions and zero sizes rejected.
- E4/C6: all six puzzles. Own enumeration of fixed-sum pass vectors gives 121/441/441/82,522/35,574/287,091 states and 11/28/46/597/113/193 wins; engine checkGoal agrees on every vector; own positive-increase distance and an engine-only applyMove BFS both give minimum 2/4/4/5/6/7. Case JSON starts equal the docs tables. L2-1 (8,31) wins, (9,32) wins, (9,31) is a 60% tie and fails (E5). Strong-group and overall ties on separate fixtures fail strictly.
- E2/E3/E8: 3,000 random move/undo/redo/reset sequences (4 cases) match my own model, with totals, sizes and bounds conserved. Frozen state is not mutated. Rejections (bad program, same level, no pass, full destination, extra fields, malformed) leave state unchanged. Hand timeline for reset, rejection, undo, redo, first goal, no goal, breakdown after commit, shuffled order.
- E6: all 16 correctness combinations, reversed pair, mixed rows, duplicates, bad indices, boundary validator.
- E7: ladder, disabled setting, no digits or direction words. E9: every ordered pair on 2 and 3 groups, middle tie/loss, bad dimensions.
- E10: all 24 cases render four distinct labels, no digits or %, identical structure, 62-char evidence labels, independent of key and level order, bad metric and mixed winners throw. All 24 render without error.
- E11/E12: score 2 vs 3, hints 0 vs 1, breakdown, build at 2x and 2x+1, no goal, final needs all three stories, missing/duplicate/foreign/unfinished give zero, level boundaries, duplicate submission, stale version, 39-star ceiling.

### FINDING (defect, severity high for server): prototype-key level ids
`applyMove` takes inherited property names as level ids. `applyMove(state,{program:'A',passFrom:'__proto__',passTo:'mid'})` returns ok:true; also 'constructor', 'toString', 'hasOwnProperty'. The clone then does `Object.prototype.passes -= 1`, so `({}).passes` becomes NaN for the whole process (global prototype pollution). A forged move request from a client could do this to the server. Cause: `row[passFrom]` lookup in engine/src/state.ts (applyMove) without an own-property check. Same pattern likely in replay/validation/parseNumbersPair lookups. Fix: use Object.hasOwn / Object.create(null) lookups, or validate passFrom/passTo against state.levels ids in parseMoveInput/applyMove. Verifying test: sim/tests/engine_pass2_proto.test.ts (currently red).

Verdict: engine PASS 2 = PASS for E1-E12 on correctness, with one open defect above. Re-run the proto test after the fix.


---
## UI PASS 2 (kiro, web/ by grok-2)
Command: `npx vitest run web --pool=threads` -> pass1 16/16 + `web/tests/pass2_ui.test.ts` (15 pass) + `web/tests/pass2_defects.test.ts` (4 tests, all RED by design, one per defect below). `npx tsc --noEmit -p web` clean. Also built the bundle twice (`vite build web --outDir %TEMP%\tth_{mock,live}`).

Verified OK: HYPOTHETICAL stamp in Shell on every page (CSS not hiding it); all 13 puzzles' public views carry no key/goal/solution/score fields, options are 4 distinct labels with opaque tokens, no digits or % in any option or row label, option order stable on resume, controlEnd null on editor/game path; pre-submit desk has no "Goal check", status, correction or star text; fixed cases start with groups closed and no subgroup rows in the DOM; locked desk disables the fieldset and removes swap/undo/reset; the four fields are one form with one submit; swaps are native buttons with square/diamond text and counts in the accessible name, selection rules refuse cross-program and same-group pairs; unlock = level N+1 needs every puzzle in earlier levels, level 1 open, stars never gate, replay keeps first stars, corrupt/level-skipping/`__proto__` localStorage rejected; numbers refs `A.<row>`/`B.<row>` match engine parseNumbersPair and content keys; live-route paths match architecture A4; consent decline makes no API call; judge path = anonymous judge_demo on L2-1 with no save (persistPolicy none).
Bundle: `VITE_API=live` build has no mock/catalog/answer text (no limitation prose, no MOCK, no tth_study). The DEFAULT build (`vite build` without VITE_API=live) ships the mock chunk world-*.js with all answer keys. **Deploy must set VITE_API=live** (no guard makes the default build fail safe).

### Defects (not fixed, per role)
- D1 (medium, U3 "opening a breakdown logs once"): Desk.tsx breakdown button stays enabled and reads "Hide group breakdown" once open, but onBreakdown only re-sends `breakdown_open` and never hides. Every click logs another event. Fix: disable it (or hide it) when showGroups is true, or make it a true toggle that sends the event only the first time.
- D4 (low): breakdown button is still active after the commit locks the case; post-commit click sends an event the server will refuse with a closed/409 error shown to the user. Disable when `locked`.
- D2 (low, F-E7): no aria-live announcement of the new counts after a swap. Moves change the table silently for screen readers. Add a polite live region with neutral counts (no goal text).
- D3 (low, F-E7): consent checkbox has no `required`; submitting unchecked silently does nothing. Add `required` or an alert message.
- N1 (note, for server/integration): the public case view still carries subgroup counts for fixed tests before breakdown_open; the UI hides them only visually. If the live GET /api/cases returns them, "breakdown logged once before commit" is bypassable by reading the JSON. Decide server-side whether to withhold group rows until the open event (F-E4 only requires visual hiding).
- N2 (note): reload mid-session: `locked` is not restored from the server (freshDesk always locked=false). Relies on the server returning the next case/refusing a refiling after acceptance. Verify on the real server (U4 disconnect-and-re-enter).
- N3 (note): not done by code review, needs a browser: keyboard-only full run with focus order, 5-minute/3-minute timing, phone viewport, Chrome and Firefox (U1, U2, U5).

Verdict: UI PASS 2 = CONDITIONAL PASS. No blocker for F-E1..F-E7 core rules (commit lock, no keys in live bundle, HYPOTHETICAL, keyboard swaps, no rates in options). Fix D1 to D3 then I re-run the same files; all four defect tests must go green.

### UI pass 2 re-run (commit 7ddc8ab)
35/35 web tests green, tsc clean. D1/D4: breakdown button disabled when open or locked. D2: polite live region lists counts only, no goal text, rendered for the whole build session so updates are announced. D3: checkbox required; the loosened regex checks the agree input tag as a whole, same strength, fair. FINAL UI VERDICT: PASS (browser checks U1, U2, U5 still open; N1, N2 for integration).


---
## BACKEND PASS 2 (kiro) at 3125f39 + working tree
Own tests: `sim/tests/backend_pass2.test.ts` (15) and `sim/tests/backend_pass2_web_contract.test.ts` (4), run `npx vitest run sim/tests/backend_pass2 --pool=threads`: 19/19 green. Black-box over real HTTP, own client, injected clock, no server test helpers. Note: the server's wire shape changed mid-pass (Claude's wire.ts, now matches web types); tests normalise the old/new shape and the contract test now passes (consent version, {action} game sessions, story/commit.headlineOptions/interactive).

Verified: B1 (N1 confirmed: GET /api/cases and events state show only overall cells for fixed tests until breakdown_open, groups appear after, repeat open does not duplicate; no key/rationale/analysis/score fields in any case, event, response, game-run or map body; options 4 distinct, no digits or %, opaque tokens, stable order on re-GET; test receipts carry no score/correction/stars), ownership (no cookie 401, foreign session 403, forged cookie refused, swapped cookie 403, study cookie refused on game routes and game cookie on study routes, future/unassigned cases 403/404), N2 (re-filing after acceptance, same or different payload and request id, is 4xx; stale events 4xx; GET old case 4xx; /next returns the next case; resume with same code gives same session and position; exactly one stored response), idempotence (same id + same payload returns the identical receipt; same id + altered payload is 409; one row), B6 (client score/item_scores, extra fields, bad arity/types/comparison, index instead of token, foreign token, negative/float seq, huge id, null/array body, malformed JSON 400, 200 KB body 413, 1000 actions 400, empty actions 400, junk URLs and methods, path traversal: all 4xx, never 5xx or a stack trace; failed batch is atomic; `__proto__`/constructor/toString/hasOwnProperty/prototype move ids leave state unchanged and `({}).passes` stays undefined in the server process), B7 (export needs Bearer: none, wrong, raw token without Bearer, ?token=, participant cookie all 401; export holds no invite code, hash, admin token or cookie name; declined or invalid consent creates no session row), B2 (two blocks of four each have all four condition x order cells once), B8a (main practice: commit at +599,999 ms accepted and the original receipt returned after expiry with one stored response; +600,000 and +600,001 refused, nothing stored, /next = incomplete main_timeout, case closed), B9 (judge_demo only L2-1 and only for the anonymous judge session; coded player refused; locked puzzle refused; `__proto__` puzzle id < 500).
Not covered here: B3 restart/persistence, B5 independent CSV replay and tamper refusal, B8/B8b 48 h delayed and incomplete-at-close timelines, B9a snapshot concurrency (agy's tests and the bots touch the export, but I did not re-derive scores independently).

### Strategy bots against the real server
Harness `sim/tests/harness_real.ts` (in-process real app, seeded rng, injected clock, rate limits off, 2,536 invitations) run with `SIM_HARNESS=... npx tsx sim/src/run.ts`; wrote `sim/results/strategy_bots.md` after 2,536 sessions and the paired admin export reconciled (10 min). Random null (1,000 seeds per arm): 33.9/33.8/33.3/32.4% editor and 34.0/33.8/32.8/34.2% worked, vs expected 33.3% (comparison 50, evidence 33, headline 25, limitation 25). Bots: expert, random-swapper 100%; overall-truster 25% on reversals and 100% on overall/mediator; reverse-draft 0% on overall; fitted-R3 0% on reversals; longest/shortest/fixed-slot at chance on headline and limitation (fixed-slot 0% comparison on reversals, 100% on overall).
Two observations for the instrument, not server defects: (1) fitted-R4, R5 and gap score 83% on reversals with headline 6/6 and limitation 6/6 (they read scope from wording, which the revised gate permits); expect these fields to be scope-readable, as already excluded from the primary outcome. (2) Evidence is 33% for them on reversals, so evidence stays the discriminating field.

### Findings
- F1 (integration, fixed during pass): UI/server wire mismatch (consent_version "v0.4" vs "pilot-consent-v1", game session body, case/next/event shapes). Now aligned in the working tree; guard test W1-W4 stays in sim/tests/backend_pass2_web_contract.test.ts. These changes are UNCOMMITTED; commit before relying on my verdict.
- F2 (sim): sim/src/client.ts read the group table before opening the breakdown, which N1 now withholds, so the expert/splitter bots crashed. I changed 2 lines in sim/src/client.ts (use the breakdown_open receipt state). It is codex's file; please keep or veto. The old projection shape is also still expected by client.ts, so my harness proxies/reshapes GET /api/cases and event state; client.ts should be updated to the final wire shape before anyone else runs it.
- F3 (low): N1 leaves overall cells keyed "overall" before the open but drops that key after (group ids only). The UI computes totals from groups, so fine; just note the inconsistency.
- F4 (low): rejected moves still advance last_seq (spec: recorded). Clients must refresh seq after a rejection.

Verdict: BACKEND PASS 2 = PASS for B1, B2, B4, B6, B7, B8a (boundaries), B9 and N1, N2, for the items I covered, conditional on committing the working tree and the sim/src/client.ts change.

Addendum: sim/src/client.ts patch revised so the bot re-GETs the case after breakdown_open (works on both the real server and codex's HTTP fixture). Full sim suite 83/83 green. The strategy_bots.md run used the earlier receipt-state variant; behaviour on the real server is the same.
