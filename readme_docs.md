# readme_docs: Specification set locked (19 Dec 2026)

## WHAT changed
The full design spec for Two True Headlines was written and reviewed. It is now locked for the build.
- v0.1: draft by Claude.
- v0.2–v0.4: extended by agy (content, scope, evaluation) and codex (features, architecture, data model, verification).
- Reviewed over 5 rounds. Agy: APPROVE. Codex: last blockers fixed. Remaining shortcut attacks are moved into automated content tests (verification C7).
- User decisions applied: a 5-level / 13-puzzle game; template-generated answer options; build in parallel; submit 20 Dec.

## WHERE
`docs/`:
| File | Contents |
|---|---|
| scope.md | problem, users, in/out of scope, design rules, success criteria |
| levels.md | 5 levels, 13 puzzles, verified build-puzzle numbers, answer templates, stars, unlock rule, pilot mapping |
| features.md | features with acceptance criteria |
| architecture.md | engine contract, components, routes, security |
| data_model.md | case/state/commit records, SQLite tables, events, export |
| content.md | all 24 cases with exact numbers and keys, plus leak-test results |
| evaluation.md | pilot design, measures, pre-registered failure rules |
| verification.md | the two-pass rule and the checklist per part |
| timeline.md | the one-day parallel plan (authoritative) |
| review_agy.md / review_codex.md | review history and independent checks |

## HOW it helps
- Builders work in parallel against frozen contracts, so they don't step on each other.
- Every number (156 table percentages, 6 build state spaces, 24 keys) was independently verified by two agents.
- Known answer-leak shortcuts are documented and become automated tests, so they can't come back silently.
