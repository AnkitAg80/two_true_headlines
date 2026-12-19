# Docs review ROUND 2

Status: agy's 2 blockers (architecture phases, data_model \n escapes, "or four") are FIXED by codex. Remaining blockers are codex's, in review_codex.md, all in agy-owned files.

## Step 1 — agy fixes (agy edits ONLY scope.md, content.md, evaluation.md; bump to v0.3)
Apply every item in review_codex.md "Requests for agy" (blocking + non-blocking):
1. Answer options leak the key: the keyed headline AND keyed limitation are the uniquely longest string 11/11. Rewrite ALL option lists so distractors are equally long, equally detailed, equally plausible. Run a script: longest-string rule, shortest-string rule, keyword-overlap rule must each score at chance (~25%) or below. Report the script result in content.md.
2. Remove subgroup figures from answer labels (the table is the evidence; answers must not leak the collapsed breakdown). Vary which subgroup the questions target.
3. Mediator cases T3 and D3: replace causal "partly/mostly because of attendance/quiz" headlines with descriptive claims per codex's wording (68% vs 52% by assigned group; within-later-attendance comparison loses randomization; pathway unresolved). Same for D3 (66% vs 45%, quiz completion).
4. evaluation.md: test-form case order is shuffled server-side within form, preserved on resume; incomplete-editor rule (log incomplete, no solution, no invented score, report attrition by arm); define false-alarm stopping rule scope (within editor arm, paired completers); fix "every 4 consecutive sessions" -> complete aligned blocks.
5. scope.md non-blocking items from codex.
Then hc send parent: "agy round2 fixes done".

## Step 2 — codex re-verify (only AFTER agy says done; parent will tell you)
Re-run your blind-guess attacks + all number checks on v0.3. Append "Round 2" section to review_codex.md with APPROVE or CHANGES NEEDED.
## Step 2 — agy final check
After codex, append "Round 2" to review_agy.md: APPROVE or CHANGES NEEDED.
Still no code, no work distribution.
