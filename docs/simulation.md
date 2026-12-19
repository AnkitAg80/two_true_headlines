# Two True Headlines: Simulated Evaluation (v1.0, Claude, 19 Dec 2026)

> **User decision (19 Dec):** no recruited human pilot is possible. Evaluation becomes:
> (1) **instrument validation** with scripted strategy bots,
> (2) **simulated usability walkthroughs** by LLM personas,
> (3) **real public users** from a Twitter post, reported exactly as collected.
>
> **Honesty rule (non-negotiable, also in the write-up):** simulated learners are **not evidence that humans learn**. Sections 1–2 show that the *scoring* tells strategies apart and that the *UI* is usable. Learning gains are reported only from real users (§3), and only if N is large enough under evaluation.md's failure rules. Otherwise the write-up says "learning effect untested".

## 1. Strategy bots (headless, deterministic, run via the real API): owner codex
Each bot plays the full pilot path (pre → practice → post → delayed) through the HTTP API, in both arms where applicable. Seeded, so results are reproducible.

| Bot | Strategy | Expected result (pre-registered) |
|---|---|---|
| expert | computes exact rates, answers the question's scope | near 100% on every item type |
| overall-truster | always picks the overall comparison + pooled winner | fails reversal items; perfect on overall-correct items |
| always-splitter | always picks by group + group winner | 100% false alarms on overall-correct items; fails mediator items |
| reverse-draft | always contradicts the draft headline | ≤ chance on headline items (the same-winner probes defeat it) |
| longest / shortest / fixed-slot | option-surface heuristics | ≤ 30% (C7) |
| fitted-shortcut | codex's Round 3–5 fitted rules | ≤ chance on private tests |
| random (1,000 seeds) | uniform choice | ~25% per item; gives the null distribution |
| random-swapper | random legal swaps until the goal is met (build puzzles) | moves-to-goal distribution vs the BFS minimum |
| greedy-planner | moves the pass that most improves the worst group | near-minimum moves |

**Pass condition:** expert ≫ every shortcut bot. Each misconception bot fails exactly the item type it should, and the false-alarm metric flags always-splitter. Any bot beating its expected band is a bug, logged as such. Output: `sim/results/strategy_bots.md` (table: bot × item type × score, plus the random null distribution).

## 2. LLM persona walkthroughs (UI, simulated usability): owner agy
Agy role-plays each persona through the deployed UI, staying in character and noting confusion, wrong turns and time. **Reported as simulated usability only.**

| Persona | Profile | What it stresses |
|---|---|---|
| Maya, 17 | good at arithmetic; trusts totals | does the build puzzle change her mind? |
| Dev, 19 | sceptical; splits everything | does Level 4 catch over-splitting? |
| Sam, 16 | English learner, reads slowly | wording load, time |
| Priya, 18 | anxious, guesses under pressure | hints, stars, retry tone |
| Leo, 20 | clicks fast, skims | random swapping; star rule |
| Judge | engineer, 3 minutes, no stats background | judge fast-path to the main puzzle |

Output: `sim/results/personas.md`, with each persona's path, friction points (severity 1–3) and fixes filed to the UI owner.

## 3. Real users (Twitter): owner user + Claude
- The public link runs the same pilot flow (consent → pre → practice → post → delayed). Assignment is counterbalanced as specified.
- Any completions are reported exactly: N, per-participant lines, and the evaluation.md failure rules. With N < 8, it is a usability observation only.
