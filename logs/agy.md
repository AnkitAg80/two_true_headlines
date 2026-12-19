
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
