# Docs review task (agy + codex)

We are BUILDING Two True Headlines (fixed version: learner builds the reversal from B-wins-everywhere start; no worked-swap hint; commit before feedback; overall-correct + mediator cases; deterministic grading; all data hypothetical). Claude wrote DRAFT v0.1 of the docs in this folder:
scope.md, features.md, architecture.md, data_model.md, content.md, evaluation.md, verification.md, timeline.md.
Background: ../../audit_consensus.md, ../../audit2_consensus.md, ../../final_consensus.md, ../../constructed_2026.md, ../../ideas_codex.md (§1).
Build order fixed by user: engine -> content -> backend -> pilot tooling -> UI LAST. Every part verified at least twice.

## Step 1: ADD / FIX (edit files directly, ONLY the ones you own, to avoid collisions)
- agy owns: scope.md, content.md, evaluation.md
- codex owns: features.md, architecture.md, data_model.md, verification.md, timeline.md
Add anything missing, fix anything wrong, recompute every number you touch with a script. Bump the header to "DRAFT v0.2 (edited by <you>)".
If you want a change in a file you do NOT own, write it in review_<you>.md under "Requests for <owner>".
Required from agy: author the pre/post Forms A and B + delayed form in content.md §5 with full verified numbers and answer keys; check the matching rule.
Required from codex: sanity-check engine API vs data model vs routes for consistency; resolve the timeline note about a minimal pilot UI before full UI.

## Step 2: FINAL REVIEW (after your edits)
Read ALL 8 files end to end (including the other agent's). In review_<you>.md list: blocking issues, non-blocking issues, numbers you independently verified (with method), and a verdict: APPROVE or CHANGES NEEDED. Do not edit the other agent's files.

Do NOT start building code and do NOT plan work distribution. When done, hc send the parent one line: files edited + verdict.
