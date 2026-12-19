# Claude: verification log

## Analysis PASS 2 (19 Dec 2026), done by Claude in place of cline, which could not authenticate
Independent recompute in Python from `analysis/fixtures/toy.csv` + `toy_enrollment.csv`. It does not use `analyze.ts` or `toy_expected.json` to compute anything; those are used only for the final comparison.

- **Primary outcome** (headline + numbers on subgroup-scope items a1/a3/b1/b3, pre and post), per participant:
  - S01 1→4 (+3), S02 1→3 (+2), S03 0→— (incomplete), S04 2→2 (0), S05 4→3 (−1), S06 no responses.
  - All **match** `toy_expected.json`.
- **Arm means of gain** (core completers only): editor 5/2 (2 of 3 enrolled), worked_example −1/2 (2 of 3 enrolled). **Match.**
- **False-alarm counts** on overall-correct items: pre 1/5, post 2/4, delayed 1/3. These agree with the per-participant flags in expected.
- **Statuses:** complete ×3, delayed_missing ×1, incomplete ×2 (main_timeout, core_incomplete with zero responses). **Match.**
- Also fixed a type error in `analysis/tests/p2.test.ts`: the wrong-answer lookup read `postSub.wrongN`; it should be `postS.wrongN`. Tests stay 7/7, tsc 0.

Verdict: **PASS**.
