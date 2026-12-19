# Persona Walkthrough Plan (agy, v1.0, 19 Dec 2026)

Scope: docs/simulation.md §2. **Simulated usability only. Not evidence that humans learn.** Output file after the runs: `sim/results/personas.md` (not this file).

## 0. Ground rules for every run
- Play the **deployed** UI in a browser, from a fresh profile (no localStorage). One persona = one fresh profile.
- Stay in character. Make the mistakes the persona would make. Do not use knowledge of the answer keys, `content.md`, or the docs.
- Never open dev tools or the API. UI only, plus keyboard where the persona would use it.
- Use the **anonymous demo / coded game** paths for game personas. Use the **study path** with a pre-issued invitation code only where stated (Maya, Dev). Study runs use synthetic invitation codes supplied by the parent, so they never pollute pilot data.
- Time every step with a wall-clock note (mm:ss from persona start).
- Severity scale: **1** = cosmetic or slight hesitation. **2** = wrong turn, re-read, or recoverable confusion. **3** = blocked, misleading, or likely to make a real user quit.

## 1. What to record (same template for every persona)
Per persona, one block:

| Field | Content |
|---|---|
| Persona, path, date/time, build/revision | |
| Entry route | demo / judge preview / coded game / study |
| Step log | numbered steps with time, what the persona saw, what they did, what they expected |
| Answers committed | per puzzle: comparison, numbers row, headline, limitation, with the reason in character |
| Outcomes | scores shown, stars, retry prompts, unlock state |
| Friction points | id, screen, quote in character, severity 1–3, proposed fix, owner (UI = grok-2, server = opencode-2, content = grok-1) |
| Wording-load notes | words or sentences that were not understood (Sam especially) |
| Time totals | per puzzle and total |
| Verdict | would this persona finish? where would they quit? |

Cross-persona checks logged once at the end: HYPOTHETICAL badge visible on every screen; keyboard-only completion; breakdown toggle default closed on read puzzles; no answer feedback before commit; no goal ticks before commit; option order differs between runs.

## 2. Personas

### 2.1 Maya, 17 (good at arithmetic, trusts totals)
- **Path:** judge preview → L2-1, then study path (pre → practice → post), editor arm.
- **Behaviour:** computes percentages by hand, believes the overall figure first, opens the breakdown only if prompted by the UI.
- **Steps:**
  1. Open the landing page. Note what she thinks the product is within 10 seconds.
  2. Start the main puzzle. Try to make B look worse overall (her wrong instinct) before reading the goal text.
  3. Make moves by clicking. Note whether locked totals are understood.
  4. Reach the goal. Note whether she notices success only after commit (no goal ticks).
  5. Commit. Choose the pooled winner at first; observe the retry or feedback tone.
  6. Read the correction. Does it change her stated belief? Record her one-sentence takeaway.
  7. Do pre/post items cold: record whether she opens the group breakdown before committing.
- **Questions to answer:** Does the build puzzle change her mind about totals? Is the correction clear without stats vocabulary?

### 2.2 Dev, 19 (sceptical, splits everything)
- **Path:** coded game, Level 1 → Level 4. Then study practice transfers.
- **Behaviour:** always opens the breakdown and picks "by group". Distrusts every headline.
- **Steps:**
  1. Play L1-1, L1-2, L1-3. Note how he reacts to L1-2 (groups agree with the overall).
  2. Play Level 4 (L4-1 count, L4-2 mediator, L4-3 unequal sizes). Always choose by group first.
  3. Record the feedback he gets when by-group is wrong. Does it explain why, in words he accepts?
  4. Re-play one puzzle after failing. Does the second attempt behave as the docs say (stars not rewritten)?
  5. Final puzzle (Front Page): all three stories, no hints. Record whether he generalises or just splits.
- **Questions to answer:** Does Level 4 actually catch over-splitting? Is the limitation claim box readable and decisive?

### 2.3 Sam, 16 (English learner, reads slowly)
- **Path:** demo, Levels 1 and 2 only, at a deliberately slow pace.
- **Behaviour:** reads every word, stops at idioms, uses a mental dictionary.
- **Steps:**
  1. Read the landing page and the first puzzle prompt. List every word or phrase that slows him (e.g. "pooled", "tier", "leader", "claim to check").
  2. Read the four headline options and four limitation options. Note whether the template wording is parseable.
  3. Complete L1-1. Record total reading time before first action.
  4. Complete one build puzzle. Record time to first move and total time.
- **Questions to answer:** Which sentences carry most of the wording load? Is any button label ambiguous? Is the 10-minute main-practice cutoff realistic for him (record elapsed time on the build)?

### 2.4 Priya, 18 (anxious, guesses under pressure)
- **Path:** demo, Level 2 (build) with hints, then Level 3.
- **Behaviour:** worries about getting it wrong, requests hints early, guesses when stuck, avoids undo.
- **Steps:**
  1. Start L2-1. Request a hint immediately. Record what the hint says and whether it gives away a move (it must not).
  2. Request all hints. Note the stars effect and how the UI tells her.
  3. Make a deliberately wrong commit. Record the retry tone: is it neutral, discouraging, or blaming?
  4. Check what happens to stars after hints and a wrong first commit.
  5. Attempt L3-1 and abandon after 3 minutes. Does the UI offer a way out that keeps progress?
- **Questions to answer:** Are hints, stars and retries encouraging or punishing? Does the star rule feel fair?

### 2.5 Leo, 20 (clicks fast, skims)
- **Path:** demo, L2-1 and L2-2, then a read puzzle.
- **Behaviour:** random-swaps until something happens, skips instructions, commits quickly.
- **Steps:**
  1. Start L2-1 and click swaps rapidly, no reading. Record move count until goal if reached.
  2. Commit as soon as the commit form appears. Pick options by position.
  3. Check what stars appear. The *Looked first* star rule (≤ 2× minimum swaps) should be missed for random swapping.
  4. On a read puzzle, skip the breakdown and answer by position. Record the score and the stars.
  5. Try undo/redo/reset spam. Record any broken state.
- **Questions to answer:** Does random swapping earn stars it should not? Does fast skimming get a free pass anywhere?

### 2.6 Judge (engineer, 3 minutes, no stats background)
- **Path:** the "Try the main puzzle" judge fast path only. Strict 3-minute budget.
- **Steps:**
  1. Land on the public URL. Start the stopwatch.
  2. Find the fast path without instructions. Record seconds to find it.
  3. Complete L2-1 end to end, including commit.
  4. Reach the correction screen. Record total time.
  5. State in one sentence what the product teaches. Record whether it matches the intended claim.
  6. Check afterwards that no stars, unlocks or progress were recorded (re-open the map).
- **Pass bar:** finishes in under 3:00 with no outside help; understands the point; no confusing dead ends.

## 3. Run order and output
1. Judge (shortest, most important) → Maya → Dev → Priya → Leo → Sam.
2. After each run, append that persona's block to `sim/results/personas.md` with the template in §1.
3. Final section of `personas.md`: friction table sorted by severity, each with owner and fix. Send severity-3 items to the parent immediately with `hc send`.
4. Every report carries the sentence: *"Simulated usability walkthroughs by an LLM role-playing personas. They show interface friction, not human learning."*

## 4. Preconditions (needed from others before running)
- Deployed or locally served UI URL, from the parent.
- Synthetic invitation codes for the study path (two arms), from the parent.
- A coded-game resume code is created by the UI itself (no setup).
