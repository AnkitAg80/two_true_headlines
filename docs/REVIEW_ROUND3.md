# Docs ROUND 3: integrate the 5-level game (supersedes REVIEW_ROUND2.md)

User decision: the app is now a level-based learning game. Read levels.md (new, Claude draft) first, then review_codex.md and review_agy.md.
Same file ownership as before. levels.md: both may edit; agy owns §2-§3 content numbers, codex owns §1, §4-§7 mechanics. Bump the files you touch to v0.3.

## Step 1: integrate (in parallel)
agy (scope.md, content.md, evaluation.md, levels.md §2-3):
- scope.md: product = 5-level / 13-puzzle game; pilot = fixed path (levels.md §6).
- content.md: switch ALL cases to template options (levels.md §4); delete hand-written option lists; author L1-2, L1-3, L4-3, L5-1..3 with exact-fraction verified numbers + keys; independently re-verify the 6 build puzzles in levels.md §2 (BFS, min swaps, solution counts); fix mediator wording per codex (descriptive, no causal-share claims); run the leak tests (longest/shortest/keyword/position <= 30%) and paste results.
- evaluation.md: apply codex's evaluation requests (form shuffling, incomplete-editor rule, false-alarm rule scope, aligned blocks) + pilot mapping to levels.

codex (features.md, architecture.md, data_model.md, verification.md, timeline.md, levels.md §1,4-7):
- Engine: N groups (2-3), template renderer, star rules, unlock rule.
- Backend/data: level manifest, progress + stars storage (pilot sessions excluded), public-demo progress in localStorage.
- verification.md: add template leak tests, star/unlock tests, 3-group invariants.
- timeline.md: re-plan Dec 19-28 with the larger content; flag if it no longer fits.

## Step 2: final cross-review
After BOTH finish Step 1 (parent will tell you), read all docs and append "Round 3" to review_<you>.md: blocking/non-blocking issues, numbers re-verified, verdict APPROVE or CHANGES NEEDED.
No code. No work distribution. hc send parent one line when Step 1 is done.
