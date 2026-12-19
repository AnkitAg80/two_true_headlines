# Two True Headlines: Timeline (v0.4, rewritten by Claude per user, 19 Dec 2026)

**New constraint (user, 19 Dec):** the user leaves the country, so **everything must be finished by Sun 20 Dec 2026**. The build runs in **parallel workstreams** against the frozen contracts (architecture.md, data_model.md, levels.md). Grok and opencode are the main builders; codex and agy are verifiers. The Devpost deadline (28 Dec, 11:45 PM CST) is unchanged; we submit early.

## Consequences
- The 48h delayed test **cannot be collected before submission** by the team. It is kept in the app: it opens automatically for any participant, and the results are reported only if the user can update Devpost before 28 Dec. Otherwise the write-up marks it "planned / untested".
- Pilot = **same-day mini pilot** (pre → practice → post) with whoever is reachable on 20 Dec, or a usability study if fewer than 8 people complete it (evaluation.md failure rules apply as written).
- The "two verification passes per part" rule stays. Pass 2 is done by a *different* agent in parallel, not the next day.

## Workstreams (parallel; owners finalised at work distribution)
| Stream | Builds | Depends on | Pass-2 verifier |
|---|---|---|---|
| S1 Engine | engine/ (N groups, moves, goal, scoring, templates, stars, unlock, replay, metrics) + tests | frozen contract only | codex |
| S2 Content | content/ JSON for 22 cases + validator + independent recompute script + leak tests | data_model.md, levels.md | agy |
| S3 Backend | server/ (Express + SQLite, routes, sessions, assignment, logging, export, progress) | engine interface (stub until S1 lands) | codex |
| S4 Pilot tooling | worked-example control, consent, analysis script + toy CSV | data_model.md export spec | agy |
| S5 UI | web/ (level map, build puzzle, read-and-commit, front page, pilot flow) | S1 done; S3 API contract (mock until live) | agy + codex |
| S6 Ship | deploy, demo video script, Devpost write-up, README | all | Claude |

## Schedule
| When | Milestone |
|---|---|
| 19 Dec, night | Docs frozen at v0.4. Repo scaffolded. S1, S2, S3 and S4 start in parallel. Pilot invites sent. |
| 20 Dec, morning | S1 + S2 pass 1 and pass 2 → **engine/content freeze**. S3 switches from stub to the real engine. S5 starts. |
| 20 Dec, midday | S3 + S4 pass 1 and pass 2 → **backend freeze**. Deploy to staging. |
| 20 Dec, afternoon | S5 pass 1 and pass 2 on the deployed build. Mini pilot sessions. |
| 20 Dec, evening | Analysis, demo video, write-up, final checks → **submit on Devpost**. |

## Cut list if behind (in this order)
1. Admin health page (F-C6).
2. Optional AI coach (already off).
3. Level 3 puzzle L3-3 (keep L3-1 and L3-2).
4. Pilot → usability study only (honestly reported).
Never cut: deterministic grading, answer-key privacy, the hypothetical labels, the two verification passes.
