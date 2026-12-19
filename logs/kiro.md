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
