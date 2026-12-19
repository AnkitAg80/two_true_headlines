# Two True Headlines review — CHANGES NEEDED

[Certain] The current answer wording gives away half the points. A blind rule also got **28/28 on the seven test cases in manuscript order**. This is a reproducible weakness in the assessment, not an observation about real students.

## Blocking issues

1. **The choices reveal the key.** I parsed both option lists from every case in [content.md](content.md) and chose the uniquely longest string by character count. It picked the keyed headline 11/11 times and the keyed limitation 11/11 times. That earns 22/44 points across all cases even after shuffling the choices. In the listed A, B and D order, choosing the second subgroup pair and by_level on the first case of each form, then overall and the pooled pair on every other case, also got every remaining test point. This rule used row names and positions only. The revised contract shuffles case order, which breaks the second shortcut. It cannot fix the first.
2. **The collapsed table leaks through the answers.** The correct A1, B1 and D1 headlines supply the subgroup figures. A learner can read those without opening the breakdown. This undermines the interpretation of opened_breakdown and conflicts with F-E4. The numbers field currently tests which row to cite. It does not establish that someone read or calculated either rate.
3. **Two correct answers teach an unsupported causal claim.** T3 headline 1 attributes part of the gain to attendance. D3 headline 3 attributes most of it to quiz completion. Random assignment supports comparing the assigned groups overall. The later behaviors were not randomized. Even if assignment changed those behaviors, these counts do not identify the mediated share of the outcome difference.

## Requests for agy

**Before freezing content**

- [content.md §§1–5](content.md) — Rewrite choices with similarly plausible, similarly detailed alternatives. Remove subgroup figures from answer labels and leave the evidence in the table. Vary which subgroup the questions target. Retest the blind rule and have a second reader check that only one answer is defensible. Preserve the same demand on A and B.
- [content.md §§4–5](content.md) — Replace the two mediator headlines with descriptive claims. For example, “Pass rates were 68% versus 52% by assigned group. Comparing students within later attendance groups loses the randomized comparison.” Use 66% versus 45% and quiz completion for D3. Explain that the pathway is unresolved.
- [evaluation.md §§2–4](evaluation.md) — Describe the listed test cases as form membership. The server shuffles within each test form, preserves that order on resume and pairs by case type. Practice stays fixed. Specify what happens when an editor cannot finish in the scheduled time. Recommended rule is to log an incomplete session, give no solution or invented score and report attrition by arm. Otherwise the weakest editors can disappear from the comparison. Define whether the false-alarm stopping rule applies within the editor arm or across arms, using paired completers.

**Non-blocking issues**

- [content.md §5.4](content.md) — A and B meet the stated magnitude match. Limit the 5–10 percentage point rule to those parallel forms. D1 has a 10.4-point overall gap and D3 is a different task. Mark N as per program. In §6 anchor hint 2 to the original table. In a legal edited A column, 0/10 strong can coexist with 33/40 weak. Keep hints out of the pilot.
- [evaluation.md §§2, 5–6](evaluation.md) — Only complete aligned enrollment blocks contain all four cells. For example, ABCD followed by DCBA contains the window BCDD. Use P01-style labels only in reports. Resume requires the separate private code. End summaries should confirm completion only. Keep December 21 work on the control to the content fixture and put the walkthrough after backend verification.
- [scope.md §§2, 5–8, 10](scope.md) — Present superiority over reading as a hypothesis. Exclude personal accounts while allowing session and admin authentication. Put consent wording in tooling and its screen in the final UI stage. The ban on prebuilt reversals applies to the editor only. Separate fewer than eight core completions (usability only) from fewer than half returning after an adequate core sample (immediate outcomes only).

## Contract and schedule review

[Certain] I read all eight v0.2 documents. I changed only the five assigned specifications and this review.

- [features.md](features.md) and [architecture.md](architecture.md) now distinguish a private goal check from feedback. A complete failed build attempt permits a neutral retry. Accepted practice commits, including T1–T3, receive explanations. Pre, post and delayed responses get receipts only.
- [data_model.md](data_model.md) connects the two-reference commit, server-side option mapping, event sequence, retries, stored responses and CSV. The phase and formatting issues in [review_agy.md](review_agy.md) are resolved in the current files. Transfer is a case kind inside practice. The options and events rows are separate, and no literal escaped newlines remain.
- [verification.md](verification.md) defines two recorded checks per stage. [timeline.md](timeline.md) puts the first functional participant flow after engine, content, backend and headless tooling. Both UI checks must pass before real sessions. December 24 is the preferred core date. A late UI gate threatens the return window.

## Independent numerical checks

[Certain] I used in-memory Python scripts. A breadth-first traversal from (7,30) via one legal exchange at a time and a separate enumeration using 4a > b and 4b − a > 115 agreed. Here a and b count strong-group passes for A and B. There are 121 reachable states and 11 strict wins. The totals stay 33/50 and 37/50. The unique shortest win (8,31) takes two swaps total, with 80% versus 77.5% and 62.5% versus 60%. Control (9,32) takes four minimum. The weak group ties at 60% in (9,31), so it fails.

I parsed 33 rows, checked all 66 displayed rates with exact fractions, summed both numerators and denominators, and checked the two references and option ranges on every key. The table gives signed A minus B gaps in percentage points in manuscript row order.

| Case | First subgroup | Second subgroup | Overall |
|---|---:|---:|---:|
| Main start | −5 | −5 | −8 |
| T1 | +5 | +5 | −605/48 |
| T2 | +10 | +10 | +10 |
| T3 | −5/3 | −10/7 | +16 |
| A1 | +5 | +5 | −10 |
| B1 | −5 | −5 | +10 |
| A2 | +8 | +8 | +8 |
| B2 | −8 | −8 | −8 |
| D1 | −6 | −8 | +10.4 |
| D2 | +8 | +8 | +8 |
| D3 | −10/3 | −20/7 | +21 |

The scripts enumerated 16 binary scoring patterns spanning 0–4 and four assignments. Core time sums to 26 minutes with eight accepted responses. Delayed adds eight scheduled minutes and three responses. A seeded 10,000-resample constant-gain fixture stayed at [2, 2]. Four of eight returns meets 50%. A one-in-four rise meets 25 percentage points. Fourteen versus ten minutes equals 40% longer and does not exceed the threshold.

Datetime checks put December 23, 24 and 25 completions at the same clock time on December 25, 26 and 27 respectively after 48 hours. December 28 at 11:45 p.m. CST converts to December 29 at 05:45 UTC. The 6 p.m. CST target leaves 5 hours 45 minutes.

**Review limit.** These checks cover the manuscript and proposed contracts. No implementation, live pilot, deployment test or learning result was produced. Recheck revised choices and the pilot rules before approval.

## Round 3

**Verdict — CHANGES NEEDED**

[Certain] The v0.3 templates pass every required C7 check. A different rule still earns **28/28 on all seven private tests without using a single rate**. This is a constructed counterexample to the assessment design. It does not measure how often students would discover the shortcut.

Reviewed [scope](scope.md), [levels](levels.md), [features](features.md), [architecture](architecture.md), [data model](data_model.md), [content](content.md), [evaluation](evaluation.md), [verification](verification.md) and [timeline](timeline.md). The old length leak and causal-share claims are resolved. The fixed practice path, game inventory, delayed gate and staged calendar agree.

### Blocking issues

1. **Question phrasing predicts the answer.** I ran a second scoring pass using the question, draft headline, program legend and row labels only. When “focusing on” appears, choose by group, cite the named row, reverse the draft winner for the every-group headline and choose the individual-benefit limitation. Otherwise choose overall, both totals and the draft winner. Pick the post-assignment limitation for a randomized trial and the direct-description option otherwise. This scored 4/4 on each of A1, A2, B1, B2, D1, D2 and D3. It survives both shuffles. The rule was fitted to these prompts. Its important implication is that every subgroup question rewards automatically contradicting the draft. Include a subgroup question where the draft winner also wins within groups, use parallel wording across opposite outcomes and require at least one piece of evidence that depends on actual values. Retest against the same rule before freezing forms. Keep the two arms matched.
2. **The limitation is underdetermined.** In content §6.1 A1, both unequal weights and the lack of individual causal evidence are real considerations. The prompt asks for a headline and never identifies the personal claim targeted by key 0. In §4.3 the district totals directly answer the question, yet key 1 requires a composition caveat. Levels §4 requires one defensible answer. Add a visible claim to evaluate for each limitation, check it independently of the private rationale and rerun C7 on all visible wording.
3. **Incomplete sessions cannot be reproduced from the specified analysis input.** Evaluation §§2–4 requires timeout handling and attrition by arm. Architecture §§4–5 has no terminal incomplete status or deadline transition. Data model §4 exports only accepted responses. Even a separate count of enrollments cannot distinguish abandonment from timeout. Define the main deadline from first open, boundary behavior for a late or retried submission, and the rule for both arms. Record a terminal reason without a score. Give analysis a pseudonymous enrollment/status extract including zero-response sessions. Test resume after expiry, a successful retry whose original acceptance preceded expiry, and a participant who never submits.

### Independent leak checks

I rendered both four-choice lists from the manuscript for each case. I counted visible characters, awarded 1/k for a keyed option in a k-way tie, compared sets of lowercase alphanumeric words, and checked all 24 permutations for each fixed slot. Each cell below is a percentage, headline / limitation.

| Cases | Longest | Shortest | Question overlap | Draft + context + question overlap | Each fixed slot |
|---|---:|---:|---:|---:|---:|
| All 22 | 25 / 25 | 25 / 25 | 23.86 / 25.00 | 15.91 / 23.11 | 25 / 25 |
| Game 15 | 25 / 25 | 25 / 25 | 23.33 / 24.44 | 13.33 / 28.33 | 25 / 25 |
| Tests 7 | 25 / 25 | 25 / 25 | 25.00 / 26.19 | 21.43 / 11.90 | 25 / 25 |

All match content §8.2 within rounding. Headline lengths equal 32 plus metric length. All limitations have 62 characters. No rendered option contains digits. The 25% position result assumes uniform shuffling and says nothing about a future implementation.

### Independent number checks

In-memory Python checks parsed 144 displayed table percentages including the control endpoint, recomputed exact fractions and checked pooled passes and denominators. All passed at displayed precision. All 22 keys agree with the declared scope, focal row, metric winner and rationale mapping. That last check tests internal consistency only. The 12 by-group prompts target rows one, two and three respectively 5, 6 and 1 times.

For each build I traversed legal exchanges by breadth-first search separately for A and B. A move affects one program, so the joint distance is the sum. I independently enumerated bounded vectors at the fixed totals, checked every distance against summed positive increases, then crossed the reachable sets and tested strict wins by integer cross-products. All starts favor B in every group and overall. The published shortest examples work.

| Build | Reachable | Strict wins | Minimum moves | Star limit |
|---|---:|---:|---:|---:|
| L2-1 | 121 | 11 | 2 | 4 |
| L2-2 | 441 | 28 | 4 | 8 |
| L2-3 | 441 | 46 | 4 | 8 |
| L3-1 | 82,522 | 597 | 5 | 10 |
| L3-2 | 35,574 | 113 | 6 | 12 |
| L3-3 | 287,091 | 193 | 7 | 14 |

A1/B1 have opposite signed gaps of equal magnitude, 5 points per group and 10 pooled. A2/B2 mirror at 8 points throughout. D1, D2 and D3 pooled gaps are +10.4, +8 and +21 points. The 13 puzzles allow 39 stars. The 26-minute core has eight accepted responses, with three more after at least 48 hours. The December 28 submission target leaves 5 hours 45 minutes before the December 29 05:45 UTC cutoff.

### Non-blocking issues

- Features F-B2 should point to content §6.4. The data model main fixture should point to §2.1. Evaluation §5 says enrollment issues the code while architecture §3 requires a previously issued invitation code.
- The “more” prompts for buses, libraries, couriers, courses and assembly ask for counts while the metric is a rate. Equal denominators conceal the mismatch. Ask for a share or use a count. The T2 draft should show made shots directly.
- The main puzzle is behind three Level 1 completions. Define how a new judge reaches it within the short walkthrough without granting campaign progress. The anonymous demo can also lose its unfinished final on expiry. Explain that limit alongside resume.
- Reserve time for the delayed session itself when booking the last return before the snapshot. A release exactly at the cutoff leaves no time to complete it.

**Boundary.** This was a document and arithmetic review only. No implementation tests, human pilot or observed learning gains are claimed.

## Round 4

**Verdict — CHANGES NEEDED**

1. **The pilot still rewards reversing the visible winner without checking groups.** A fitted rule scored **27/28** across the seven private cases with the breakdown closed. When the claim says “any single”, choose by group, reverse the visible overall winner, select the individual limitation and cite row one for “more” or row two for “fewer”. Otherwise choose overall, both totals and the pooled winner, with the post-assignment limitation for randomized trials and the direct description otherwise. Only A1’s evidence pair failed. The new bus counterexample is outside the pilot. All three pilot subgroup prompts still reverse. This shortcut uses the displayed overall comparison, unlike the older text-only attack. It is a counterexample, not observed learner behavior. Before claiming discrimination, include matched same-winner subgroup probes in both pilot forms and test the shortcut again. Otherwise limit the December 20 report to usability and observed choices.

2. **The release instructions conflict.** [Timeline](timeline.md) requires parallel work and submission December 20. Features, architecture and verification still forbid overlapping stages. Scope and evaluation still schedule delivery after departure. Make the December 20 timeline authoritative for starts, retain two checks against the integrated build before any pilot, and distinguish the submission snapshot from study_close_at. Closing collection on December 20 would block the promised delayed form. Report retention as untested at submission. If the core misses eight completions, use the usability fallback.

**Independent rerun.** The old fitted rule scored 12/28 on tests and 28/88 overall when unnamed draft winners receive no headline credit. Defaulting to A instead gave 15/28 and 33/88. C7 passed for all, game and test subsets. Length and each display slot scored 25%. The maximum keyword overlap across question, question plus claim and full visible text was 28.57%. Exact fractions verified all 144 table percentages, totals and 22 keys against declared scopes and rationales. Breadth-first search and fixed-sum enumeration agreed on all six builds, with 11, 28, 46, 597, 113 and 193 wins and minimum distances of 2, 4, 4, 5, 6 and 7 swaps. The 600-second cutoff, retry exception and zero-response reporting now agree across the contracts.

## Round 5

**Verdict — CHANGES NEEDED**

1. **Both new probes reveal themselves.** The unchanged Round 4 rule scored 32/36 on nine tests, missing both new headlines and getting 2/4 pre/post subgroup headlines right. I changed one decision only. For subgroup drafts containing “stands at”, keep the visible overall winner. Otherwise reverse it. That scored **34/36, including 4/4 pre/post subgroup headlines and 9/9 headlines overall**, without opening a breakdown. Only A3 and B3 use that phrase, and both show 84% versus 76%. This fitted shortcut is a counterexample, not student data. Use the same neutral draft structure across paired items and vary pooled gaps independently of reversal status. Until retested, do not infer subgroup inspection from headline accuracy.
2. **The acceptance checks still exclude the probes.** Features F-B2, scope §8 and verification C1/C4/C7 still specify 22 cases or two cases per pre/post form. B8 requires eight core responses. Update the gates to 24 cases, nine private tests, three per form and ten core responses plus three delayed. Otherwise a compliant build fails B8.

**Schedule blocker resolved.** All five override notes defer to the December 20 parallel timeline. Two integrated passes precede the pilot. Submission and study close are separate, with retention untested at submission.

**Independent checks passed.** All 156 displayed table percentages, pooled counts, 24 keys, focal rows and six build state spaces checked out. A3 has B ahead by 10 percentage points in each tier and 8 overall, with 60 local versus 40 express runs for B. B3 mirrors those gaps for A, with 90 evening versus 60 morning learners. C7 passed across all, game and private subsets. Length and each fixed position scored 25%. Maximum word overlap was 27.78% across prompts, prompts with claims and full stories.

done
