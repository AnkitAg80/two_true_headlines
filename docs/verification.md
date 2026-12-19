# Two True Headlines: Verification Plan — DRAFT v0.4 (edited by codex)

> **OVERRIDE (19 Dec, user decision):** [timeline.md](timeline.md) v0.4 is authoritative. Stages may overlap (parallel workstreams), and the build is submitted **20 Dec**. Every part still needs two passes by different agents, and the **integrated** build needs two passes before any pilot session.

**Every part requires two recorded passes.** This checklist defines future acceptance, not completed work.

1. Author runs automated tests and records the exact command, revision, fixtures, seed where relevant and result.
2. A different reviewer reruns the suite against the same revision and makes a fresh check using independent arithmetic, a second implementation, adversarial inputs or hands-on browser checks. Repeating the same script twice is insufficient.
3. Log date, reviewer, evidence, checked IDs and disposition for each pass in the future docs/verification_log.md. Fix failures and repeat both checks for the affected part and dependent checks. Keep the next stage closed until both passes succeed. No pilot on an unverified UI.

## Engine · F-A1–A8

- [ ] E1 Compare exact fractions before rounding. Confirm 31/40 = 77.5% < 8/10 = 80% and pooled rates 33/50 and 37/50. Reject unsafe counts and zero sizes. Exercise cross-products beyond safe floating-point precision.
- [ ] E2 Run 10,000 seeded random action sequences. After each step verify immutability, bounds, totals, locked sizes, undo/redo, redo invalidation and reset. Independently replay sample traces.
- [ ] E3 Reject bad programs, extra program fields, unknown or identical levels, empty pass sources, full destinations and unavailable history actions. Rejections cannot change the table.
- [ ] E4 Traverse all 121 states from (7,30) by legal swaps. Compare with a separate exact-ratio enumeration. Require 11 wins, unique shortest win (8,31) in two moves, and control (9,32) in four minimum moves.
- [ ] E5 Reject (9,31), tied at 60% in the weak group. Test strong and overall ties on independent fixtures.
- [ ] E6 Exercise all 16 combinations of correct/incorrect items, range 0–4, reversed reference order, invalid indices, duplicates, missing fields and mixed pairs. Reject free text at the request boundary.
- [ ] E7 Inspect each allowed hint in context. Reject worked moves, target counts or implied directions. Check pilot settings suppress disabled hints.
- [ ] E8 Compare event-only replay with a hand timeline including reset, rejection, undo, redo, late re-entry, first goal, later loss of goal and no goal. Check moves_to_goal and seconds_to_goal, not just final state.

- [ ] E9 For two and three groups, exercise every ordered source/destination pair in both programs, including first to last. Check untouched groups and other program, conserved totals, valid bounds, strict all-group victory and a tie or loss only in the middle. Reject mismatched groups and unsupported dimensions.
- [ ] E10 Render all templates independently of keys. Check four distinct labels per list, alias mapping, count versus rate and unchanged labels through swaps. Reject mixed winners on scored tables.
- [ ] E11 Test first accepted scores 2 and 3, zero versus one hint, opening before versus after commit and builds exactly at and one move over twice each minimum. Verify reset, retries, replay, loss of goal and clock changes. Final puzzle needs three commits and each star requires all three qualifying stories.
- [ ] E12 Start with Level 1 only. Test every level boundary, a missing puzzle, zero-star completion, duplicate submission, stale version and maximum 39 stars. No pilot stars or unlock checks.

## Content · F-B1–B3

- [ ] C1 Run `npm run validate:content` on all 24 records (15 game and 9 private) and intentionally corrupt a count, key, option, solution, label, level ID and form membership in separate negative fixtures. Fail closed.
- [ ] C2 Independently recompute counts, pooled fractions, displayed rounding, strict comparisons, all winning keys and control endpoint. Include every table in [content.md](content.md).
- [ ] C3 A second reader checks each story for one defensible headline and limitation, including observational versus randomized claims. Score each real key and one-item mutations. Confirm correct and misleading option indices after permutation. Run a blind longest-option baseline for each list and flag systematic success. Ensure closed breakdowns do not expose the subgroup numbers in choices.
- [ ] C4 Compare A and B on level sizes, absolute gaps, winner direction, item type and wording. Report D separately. Numeric matching is not proof of equal difficulty. Verify 15 game cases across 13 puzzles plus 9 private tests, 3 each in forms A, B and D. Only the four prescribed practice stories overlap game and pilot.
- [ ] C5 Require hypothetical labels, anonymous stories, no key hints in IDs and no test keys or solutions in public artifacts.

- [ ] C6 Traverse all six starts by breadth-first search. Independently enumerate bounded pass vectors with fixed sums and compare exact win sets and minimum distances to [levels §2](levels.md). Check every winning key. For a second distance calculation sum positive pass increases across both programs.
- [ ] C7 Run blind rules separately on headlines and limitations over all 24 distinct cases (15 game and 9 private), once per case. Pick longest and shortest visible text by character count, greatest distinct word overlap with the question (lowercase alphanumeric tokens), and each fixed display position. Average ties uniformly over the shuffled orders, including the 24 equally likely permutations for a fixed slot. Give a tied key 1/k credit among k tied choices. Report each rule and field separately. Require each ≤30%, limitation length ratio ≤1.15, and no figures or hard-coded options. Inspect test-only results separately. Include visible limitation claims in a second full-story overlap check. Repeat after any copy edit.

  Require automated regression tests in `npm run validate:content` for the [Round 3–5 fitted shortcuts](review_codex.md). Freeze each rule below. Feed it only visible inputs with the breakdown closed. Keep answer keys and case IDs out of prediction. Score semantic choices after shuffling. Rerun on every content change.

  - **Round 3** uses question and draft only. “Focusing on” selects by group, the named row, the opposite of the draft winner and the individual limitation. Otherwise select overall, totals, the draft winner and the randomized-trial or direct-description limitation. Test both abstention and default A for unnamed winners.
  - **Round 4** uses the visible pooled winner. “Any single” in the claim selects by group, the first row for “more” or second for “fewer”, the opposite winner and the individual limitation. Otherwise select overall, totals, the pooled winner and the trial limitation if randomized, direct description otherwise.
  - **Round 5** applies Round 4 but keeps the pooled winner on subgroup drafts containing “stands at”. Include a separate variant that recognizes the 84% versus 76% pair instead of the phrase.
  - **Hard gate (revised 19 Dec by Claude, after agy's content pass 2): gated per item type.**
    (a) **Matched subgroup headlines A1/A3/B1/B3:** every attack scores ≤ 2/4 (binary chance). This is the reasoning-sensitive gate, and validation FAILS if it is exceeded.
    (b) **Overall-scope headlines:** not gated. The visible pooled winner is the correct answer by design, so a rule that reads it is reasoning correctly, not exploiting a leak.
    (c) **Comparison and limitation fields:** the scope can be read from the question/claim wording by design, so they are not gated. They are reported as *scope-reading* measures and **excluded from the primary outcome** (see evaluation.md override).
    (d) **Subgroup-scope evidence ("numbers"):** every attack scores ≤ chance, where chance = 1/(number of group rows). Ruling out the overall row comes from reading the scope, which is allowed. Validation FAILS if exceeded. *(Added 19 Dec after grok found the "more → row 1 / fewer → row 2" cue. Fixed by swapping d1's display row order; counts and keys are unchanged.)*
    The validator prints every attack's per-field observed and expected hits and exits non-zero only on (a). The original rule below is kept for the record and is superseded.
  - *(Superseded)* **Hard gate.** For each attack on the 9 private tests, fail validation above uniform random choice for each field. Chance is 1/2 for comparison, 1 divided by the number of selectable row pairs for evidence, and 1/4 each for headline and limitation. Sum per-item probabilities for expected hits. Count abstentions as misses and compare before rounding. Also require at most 2 correct winner predictions across the 4 matched subgroup headlines A1/A3/B1/B3 when scope is given (binary chance). Report observed and expected hits per attack and field. The 30% wording tolerance never applies to these attacks. Include the known leaky fixtures as negative controls.

## Backend · F-C1–C8

- [ ] B1 Inspect every public response and bundle. Reject access to another participant, future form, control endpoint in editor, unassigned cases and delayed data before release. Confirm the same option order after resume, server-only index mapping and no goal markers before commitment.
- [ ] B2 Exercise concurrent enrollment, retries and a partial last block. Each complete aligned block contains all four assignments exactly once. A window spanning two blocks may repeat a cell.
- [ ] B3 Declined consent creates no row. Resume with the same code preserves assignment, phase, committed fields, first open time and history after restart. Force different within-form orders with test seeds. Check each test appears once, resume keeps its order and analysis pairs by case type regardless of position.
- [ ] B4 Compare direct engine scores with server output in storage for all wins and fixed cases. Forge a client score and replay a stale state. A rejected attempt cannot unlock a case. Retry after a lost receipt creates no duplicate response.
- [ ] B5 Independently replay stored events against frozen content and compare all CSV fields. Tamper with a score in a test database and require export refusal. Verify a partial session and omitted free text.
- [ ] B6 Check malformed, unknown, oversized, out-of-order and foreign requests, including forged server events, duplicate request IDs with altered payloads and failed batches. Verify no partial writes.
- [ ] B7 Refuse missing, wrong and URL-based admin credentials. Inspect logs for secrets. Restore the database onto persistent storage and repeat a resume check.
- [ ] B8 Script both orders in both conditions through pre → practice (main plus T1–T3) → post → delayed. Check exactly 10 accepted core responses (3 pre, 4 practice, 3 post) and 3 delayed across the 9 private tests and 4 shared practice cases. Test just before, exactly at and after 48 hours using a controlled clock.

- [ ] B8a Use a controlled server clock in both arms. Require first main open before table access. Test separate runs at 599,999 ms, 600,000 ms and 600,001 ms after open. Only the first can newly commit. Drop its receipt and retry after expiry and restart. Require the original receipt, one response and no timeout. A different payload under that ID must conflict. Reopening, undo and reset cannot extend the deadline.
- [ ] B8b Disconnect before a commit, including after reaching the goal. Export after expiry without another client request. Resume after restart and check terminal incomplete, main_timeout, effective deadline, no solution, no new response or further access. Enroll another participant who never opens or submits. Require one enrollment row and zero response rows, active before close and core_incomplete at close. Verify missing delayed submissions preserve post outcomes.
- [ ] B9 Exercise coded resume after restart mid-final, duplicate completion and replay. Reject a locked puzzle, foreign run and pilot cookie. Verify no early final corrections, no study export rows and no durable demo progress on the server.
- [ ] B9a Confirm export.zip uses one snapshot even during concurrent submissions. Check both files for secrets, reject unauthorized requests, and verify no game records. Test judge_demo for L2-1 only. Refuse other puzzle IDs and coded or study credentials in preview mode.

## Pilot tooling · F-D1–D3

- [ ] P1 Run the protocol headlessly. Compare both arms’ instructions, practice duration target, canonical tables, feedback boundaries and fixed transfers. Verify consent and return wording. The control uses no interactive moves.
- [ ] P2 Run `npm run analyze -- export.csv enrollment.csv` on hand-scored data. Include negative, zero and positive paired gains, non-returners, missing phases, unequal groups and empty denominators. Resample whole participants within arm 10,000 times with a logged seed for descriptive 95% percentile intervals. Independently recompute a constant-gain interval and all decision thresholds in [evaluation §4](evaluation.md). Check exactly eight completers, 50% returns, a 25 percentage point increase, equal mean gains and the strict greater-than 40% timing flag. Count an OR false alarm only once. Confirm zero-response enrollments count toward arm totals and never enter gains. Reject orphan responses, duplicate enrollment IDs and inconsistent counts. Check the return booking allows the whole delayed session before close.

## UI last · F-E1–E9

- [ ] U1 Observe an unaided first-time main demo completion within five minutes and a separate judge walkthrough under three minutes. Open L2-1 directly in a fresh anonymous judge preview and again with existing demo progress. Confirm no stars, unlocks or progress changes after completion. Verify the expiry warning, loss of unfinished demo work only, noncanonical victory, retry, resume, stalled practice and return instructions.
- [ ] U2 Complete with keyboard only, then check touch, focus, headers, non-color labels, announcements and readable denominators.
- [ ] U3 Check HYPOTHETICAL on all screens. Tests and transfers start collapsed. Opening a breakdown logs once before commit. Verify goal and answer feedback stay hidden visually and from screen readers.
- [ ] U4 Verify four fields lock together, no answer feedback on cold tests, both arms receive guided transfer feedback only after submission, and no model calls occur. Disconnect during submit and re-enter without double counting.
- [ ] U5 Run both conditions in desktop Chrome and Firefox and a phone-width viewport against the deployed service. Re-export each run. Keep synthetic verification sessions outside study data. Repeat affected checks after polish.
- [ ] U6 Play all levels through both game paths. Check map labels, all stars, reload, denied or corrupt demo storage, version changes and final feedback timing. Confirm the pilot has none of the game controls or rewards.
