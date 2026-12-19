# Work Split (v1.0, Claude, 19 Dec 2026): parallel build, submit 20 Dec

User decisions: parallel build; the step-by-step "proceed" gate is waived for this project; there is no human pilot (see [simulation.md](simulation.md)). Grok and opencode build, codex and agy verify, Claude integrates.

## Hard rules for every agent
1. **Work only inside your own directory** (table below). Never edit another agent's directory, `docs/`, or root config. If you need a change there, `hc send` the parent (Claude).
2. **Don't install dependencies.** Already installed at the root: typescript, vitest, fast-check, tsx, express, zod, react, react-dom, vite, @vitejs/plugin-react and @types/*. Need another? Ask Claude.
3. **SQLite = built-in `node:sqlite`** (Node 24). This replaces better-sqlite3 in architecture.md, so no native builds are needed.
4. Contracts are frozen: `docs/architecture.md` (engine API + routes), `docs/data_model.md`, `docs/levels.md`, `docs/features.md`, `docs/content.md`. If a contract is wrong, report it; don't silently diverge.
5. **Two verification passes per part.** Pass 1 = your own tests, green, with the command output pasted into `logs/<you>.md`. Pass 2 = the assigned verifier re-runs the tests and does its own independent check. A part is DONE only when both are logged.
6. Don't use git; Claude commits. TypeScript strict. No `any` in exported types. Exact fractions only; no floats in decisions.
7. When a milestone is done: append to `logs/<you>.md`, then `hc send` the parent one line. (Codex: write the line at the end of `logs/codex.md`; your hc send fails.)

> **19 Dec update:** agy is out of quota (resets 21 Dec). Its row (analysis/, content pass 2, persona walkthroughs) was reassigned to **opencode-3** (pane ce-opencode3, t3v). **Later on 19 Dec:** agy is back (user raised its limits; model is now Claude Sonnet 5.5). Final split: **opencode-3 owns analysis/**; **agy does content pass 2 and the persona walkthroughs** (it writes only `sim/results/personas*.md`).

## Assignments
| Agent | Pane | Owns | Builds | Then |
|---|---|---|---|---|
| **opencode-1** | ce-opencode (t3n) | `engine/` | S1 engine: model (2–3 groups), applyMove, rates, checkGoal, scoreCommit, template renderer, stars, unlock, replay, metrics, selectHint. Tests E1–E12 (vitest + fast-check). Export everything from `engine/src/index.ts`. | Fix the verifier's findings |
| **opencode-2** | ce-opencode2 (new) | `server/` | S3 backend: Express + node:sqlite, every route in architecture.md §4, sessions/assignment blocks, option-token mapping, events/responses/receipts, deadlines/incomplete status, export CSV + enrollment extract, game progress. Import the engine from `@tth/engine`. Until it lands, code against the contract signatures. Tests B1–B9 (supertest-free: use `fetch` against an ephemeral port). | Integrate with the real engine |
| **grok-1** | ce-grok (t3r) | `content/` | S2 content: all 24 cases as JSON exactly per content.md + levels.md, a manifest, `scripts/validate.ts` (C1–C7, including the shortcut attacks as automated tests), an **independent** recompute script that does not import the engine. | Support UI copy |
| **grok-2** | ce-grok2 (new) | `web/` | S5 UI: Vite + React. Level map, build puzzle (student cards, swaps, goal meter, undo/reset), read-and-commit form, front page/correction, pilot flow (consent → pre → practice → post → delayed), judge fast path, stars, a11y (keyboard swaps, colour-blind palette, labels). Start now against the route contract with a local mock; switch to the real API when the server lands. | Fix persona findings |
| **codex** | ce-codex (t3p) | `sim/` + verifier | **Pass 2** for engine (as soon as opencode-1 logs pass 1) and backend. Then strategy bots (simulation.md §1) through the real API. | Integrated-build pass |
| **agy** | ce-agy (t3q) | `analysis/` + verifier | **Pass 2** for content. Then `analysis/` (analyze.ts + toy CSV, P2). Then persona walkthroughs (simulation.md §2) on the deployed UI. | Integrated-build pass |
| **Claude** | t3m | root, docs, git, deploy | Orchestration, integration, commits, deployment, README, Devpost write-up, demo video script | — |

## Dependency order (start everything now; wire up as things land)
```
engine (opencode-1) ──► backend real wiring (opencode-2) ──► strategy bots (codex)
content (grok-1) ─────► backend case loading            ──► persona runs (agy)
UI mock (grok-2) ─────► UI on real API ───────────────────┘
```
