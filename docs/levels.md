# Two True Headlines: Game Levels (DRAFT v0.4, 19 Dec 2026)

> **Decision (user, 19 Dec):** the app is a **level-based learning game**: 5 levels, 13 puzzles. Answer options are **generated from fixed templates**, not hand-written. This replaces hand-written option lists in content.md.
> The **pilot study keeps a fixed path** (see §6), so both arms get equal exposure. The game is the product; the pilot is the evidence.

## 1. Level map

| Level | Name | Learner action | Puzzles | New skill |
|---|---|---|---|---|
| 1 | **Spot it** | Read a fixed table, commit | 3 | Is the overall number hiding something? (Not always.) |
| 2 | **Build it** | Swap passes until A wins every group while B still wins overall (2 groups) | 3 | Group size drives the overall rate |
| 3 | **Build it harder** | Same, with 3 groups and uneven sizes | 3 | Generalise beyond 2 groups |
| 4 | **Don't split** | Read a fixed table, commit | 3 | When the overall rate is the right answer; post-treatment splits mislead |
| 5 | **Front page** (final) | 3 mixed unseen stories, no hints | 1 (×3 stories) | Transfer / mastery check |

Start with Level 1 open. Within an open level, play puzzles in any order. Each fixed puzzle finishes on a complete accepted commit regardless of score. A build also requires the strict goal on the submitted table. Finish every puzzle to open the next level permanently for this version. Stars never gate access. Replays are available. The anonymous “Try the main puzzle” preview opens L2-1 directly, even with Level 2 locked. It gives normal feedback without awarding stars, saving progress or changing campaign unlocks.

L5-1, L5-2 and L5-3 are the ordered stories of **one** final puzzle. Save each accepted story separately. Withhold all three corrections until the last commit. The map has 13 puzzles, backed by 15 game cases. Seven additional cases are pilot-only.

## 2. Build puzzles (Levels 2–3): verified 19 Dec by exhaustive BFS, exact fractions
Start: B wins every group **and** overall. Goal: A > B strictly in **every** group; overall is unchanged (sizes and program totals are locked).

| ID | Story | A (passes/size per group) | A total | B (passes/size per group) | B total | Reachable states | Valid end states | Min swaps |
|---|---|---|---|---|---|---:|---:|---:|
| L2-1 | coaching centres (= `main-coaching`) | 7/10, 26/40 | 33/50 | 30/40, 7/10 | 37/50 | 121 | 11 | **2** |
| L2-2 | clinics | 15/20, 48/80 | 63/100 | 64/80, 13/20 | 77/100 | 441 | 28 | **4** |
| L2-3 | bootcamps | 12/20, 33/60 | 45/80 | 39/60, 12/20 | 51/80 | 441 | 46 | **4** |
| L3-1 | uneven schools | 8/10, 18/30, 24/60 | 50/100 | 50/60, 19/30, 5/10 | 74/100 | 82,522 | 597 | **5** |
| L3-2 | tutors | 8/10, 12/20, 16/40 | 36/70 | 34/40, 13/20, 5/10 | 52/70 | 35,574 | 113 | **6** |
| L3-3 | hospitals | 17/20, 18/30, 15/50 | 50/100 | 44/50, 19/30, 7/20 | 70/100 | 287,091 | 193 | **7** |

Group order is strong → (middle) → weak. A is small in its strong group, and B is big in its strong group. A 2-group puzzle needing exactly 3 swaps was not found under round-number filters, so L2 runs 2 → 4 → 4. L2-3 is harder in a different way: a milder size imbalance (1:3 instead of 1:4).
**Independent verification (agy, 19 Dec 2026 — `verification.md` C6):** All 6 start states, reachable counts, valid win sets, and minimum swap distances were independently recomputed via exact-fraction BFS, bounded fixed-sum enumeration, and positive-increase distance (`sum max(0, target − start)` across both programs). All three methods match the table above exactly.

## 3. Read-and-commit puzzles (Levels 1, 4, 5)
| ID | Case ID | Kind | Summary / Source |
|---|---|---|---|
| L1-1 | `t1-hospitals` | reversal hidden by overall | Hospital survival by admission severity (`content.md` §1.1) |
| L1-2 | `l1-2-buses` | **consistent winner across groups** (equal sizes, draft winner also leads every group) | Bus on-time rate across two schedule tiers (`content.md` §1.2) |
| L1-3 | `l1-3-shelters` | reversal hidden by overall, new context | Animal shelter 30-day adoption by intake age (`content.md` §1.3) |
| L4-1 | `t2-freethrows` | overall is right: question asks for a total count | Basketball free throws across home/away arenas (`content.md` §4.1) |
| L4-2 | `t3-tutoring` | mediator: splitting by a post-treatment variable misleads | Randomized tutoring trial split by revision attendance (`content.md` §4.2) |
| L4-3 | `l4-3-districts` | overall is right: unequal sizes, whole-population question | Whole-district senior graduation for diploma planning (`content.md` §4.3) |
| L5-1 | `l5-1-batteries` | Front page 1/3: reversal hidden by overall | EV battery 5-year checks by climate zone (`content.md` §5.1) |
| L5-2 | `l5-2-libraries` | Front page 2/3: honest overall (equal group sizes) | Library on-time returns across print/media loans (`content.md` §5.2) |
| L5-3 | `l5-3-reminders` | Front page 3/3: post-treatment mediator | Randomized SMS clinic reminders split by online confirmation (`content.md` §5.3) |

**Pilot test forms A, B, D ([content.md §6](content.md)) never appear in the game**, so test items stay unseen.

## 4. Template-generated answer options

Render two lists of four in canonical index order, then shuffle them independently for display. No case-specific answer prose, figures, group results or answer-bearing IDs. Keep the table legend visible with A and B mapped to the named programs. Comparison choices are overall and by group. The evidence picker cites both cells of one named row or both totals.

**Headline** uses the same metric noun phrase throughout a case. Use the single-letter table aliases. Canonical indices 0–3 are as follows.

1. A had the higher {metric} when combined.
2. B had the higher {metric} when combined.
3. A had the higher {metric} in each group.
4. B had the higher {metric} in each group.

Use pooled counts for a count question and ratios of sums for a rate question. Compare the same metric within each group. Reject ties and mixed group winners in scored tables. For builds validate all winning tables, never constrain intermediate swaps this way. Two claims can be true. Require exactly one that answers the requested scope. A named subgroup question must explicitly request the across-group headline and cite its focal row.

Show a specific claim beside every limitation question before submission. Keep the private rationale and key hidden. **Limitation** asks which consideration addresses the specific inference challenged in the prompt. The four fixed choices each have 62 characters.

1. Observed results cannot establish a benefit for an individual.
2. Different group sizes change the weights in the pooled result.
3. Splitting after assignment can compromise the fair comparison.
4. The recorded totals answer this descriptive question directly.

Key respectively for an individual causal claim, a composition explanation, a post-assignment split or a straightforward pooled description. Reject ambiguous prompts. A randomized contrast alone cannot establish a mediated share. The validator requires longest ≤ 1.15 × shortest and the four blind checks in [verification.md](verification.md). Equal lengths alone do not certify the keyword check.

## 5. Stars and completion

Award once per puzzle on first completion. Preserve the original award on replay. No clock points. Carry history across retries, resets and resume. Unfinished attempts earn nothing.

- **Right call** earns one star for at least 3/4 on the first accepted commit.
- **On your own** earns one star for zero hints shown, including puzzles with hints disabled.
- **Looked first** earns one star on a read puzzle for opening the breakdown before submission. On a build, count all accepted swaps through the first goal, including swaps later undone. Require at most twice the verified minimum. Undo, redo and reset cannot erase usage. A lost goal must be regained before acceptance.
- For the final puzzle, apply each criterion across all three stories independently. Award that star only if every story meets it. No hints in the final. Maximum 39 stars across the game.

## 6. Pilot mapping

Consent → pre (A or B) → practice → post (other form) → delayed (D). Shuffle within test forms once. Practice always runs L2-1 (editor builds, control reads) then L1-1, L4-1 and L4-2 as guided transfers. Use only these four game cases. Both arms share the same timed main practice rule in [architecture §5](architecture.md). No game progression, map, stars, hints or unlock checks in the pilot. Offer a separate game after delayed completion without importing study history.

## 7. Saving progress

Coded players resume server-side by a separate private game code. Public demo progress lives only in versioned localStorage on that browser. Clearing or blocking storage can lose saved demo progress. Warn before play that server expiry restarts the unfinished anonymous puzzle, including any partial final. Completed local awards remain on that browser. Never store a credential there. Both paths use the same completion and star rules. See [data model](data_model.md) and [routes](architecture.md).
