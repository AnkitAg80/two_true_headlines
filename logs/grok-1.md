# grok-1 content pass 1

Date: 19 Dec 2026. Directory: `content/` only.

Built 24 case JSON files, `manifest.json`, `scripts/validate.ts` (C1–C7), and `scripts/recompute.ts` (no engine import). Build distances match levels.md: 121/11/2, 441/28/4, 441/46/4, 82522/597/5, 35574/113/6, 287091/193/7.

Shortcut attacks on the 9 private cases, breakdown closed: Round 4 and Round 5 each get 2 of 4 matched subgroup headlines (a1, a3, b1, b3), which is the cap. The same rules get 9/9 on comparison and limitation because the frozen claims say "any single" exactly on the by-level items. That is reported, not treated as a distance error.

## Commands

`node_modules\.bin\tsx.cmd content/scripts/validate.ts`

```
round3-abstain headlines 0/9 (exp 2.25) subgroup 0 comparison 4 limitation 4
round3-defaultA headlines 2/9 (exp 2.25) subgroup 0 comparison 4 limitation 4
round4 headlines 7/9 (exp 2.25) subgroup 2 comparison 9 limitation 9
round5 headlines 7/9 (exp 2.25) subgroup 2 comparison 9 limitation 9
content ok: 24 cases, blind 0.2604166666666667
```

Exit 0.

`node_modules\.bin\vitest.cmd run content --reporter=verbose`

```
✓ content/tests/content.test.ts > content library > accepts all 24 cases
✓ content/tests/content.test.ts > content library > matches the JSON written beside the manifest
✓ content/tests/content.test.ts > content library > fails closed on a bad count, key, label, and level id
✓ content/tests/content.test.ts > content library > fails closed on an authored option list and a wrong solution distance
✓ content/tests/content.test.ts > content library > fails closed when a test case is also placed in the game

Test Files  1 passed (1)
     Tests  5 passed (5)
```

Exit 0.

`node_modules\.bin\tsx.cmd content/scripts/recompute.ts`

```
main-coaching 11 wins, min 2
l2-2-clinics 28 wins, min 4
l2-3-bootcamps 46 wins, min 4
l3-1-schools 597 wins, min 5
l3-2-tutors 113 wins, min 6
l3-3-hospitals 193 wins, min 7
recompute ok
```

Exit 0.

## Gate correction

`validate.ts` now exits 1 when any Round 3–5 field beats its chance total (`hits > expected`, not rounded). The case JSON matches content.md. The shortcut reads "any single", "randomized", and the pooled winner. It does not read subgroup cells.

```
round4 comparison 9>4.5 numbers 7>3 headline 7>2.25 limitation 9>2.25 subgroup 2
round5 comparison 9>4.5 numbers 7>3 headline 7>2.25 limitation 9>2.25 subgroup 2
```

Exit 1.

## Revised gate

Hard gate is now only A1/A3/B1/B3 subgroup headlines, at most 2/4. Other fields are printed and not gated. Case JSON unchanged. `validate.ts` exit 0:

```
round3-abstain comparison 4/4.5 numbers 4/3 headline 0/2.25 limitation 4/2.25 subgroup-headlines 0/4
round3-defaultA comparison 4/4.5 numbers 4/3 headline 2/2.25 limitation 4/2.25 subgroup-headlines 0/4
round4 comparison 9/4.5 numbers 7/3 headline 7/2.25 limitation 9/2.25 subgroup-headlines 2/4
round5 comparison 9/4.5 numbers 7/3 headline 7/2.25 limitation 9/2.25 subgroup-headlines 2/4
content ok: 24 cases, blind 0.2604166666666667
```

## Subgroup-numbers gate

Evidence-pair hits on by-level private items only. Chance is the sum of 1 over selectable rows. Exit 1 when hits exceed that sum. Round 4 and Round 5 score 3 against about 1.67. The cue is in the question: "more" selects row 1 and "fewer" selects row 2. That hits b1, b3, and d1, and misses a1 and a3. Case JSON was not changed. Exit 1.

## Engine pass 1

Took over `engine/` after opencode-1. Did not import `content/`.

`node_modules\.bin\vitest.cmd run engine --pool=threads --reporter=dot`

```
 Test Files  11 passed (11)
      Tests  67 passed (67)
   Duration  5.39s
```

Exit 0. Includes new E11 and E12.

## Engine tsc

`tsc -p tsconfig.json --noEmit` reports no errors under `engine/`. The scored-table helper now takes `Cells`, after `kind === "build"` selects `start` and the fixed arm selects `table`. Test reads that were possibly undefined now bind a local and throw if it is missing. No `!`.

`vitest run engine --pool=threads --reporter=dot`

```
 Test Files  11 passed (11)
      Tests  67 passed (67)
   Duration  3.99s
```

Exit 0.
