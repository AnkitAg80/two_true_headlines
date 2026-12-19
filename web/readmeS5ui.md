# S5 UI

## What changed

The browser app for Two True Headlines is in `web/`. It is a Vite + React client for the frozen study and game routes. The default client is an in-memory mock of those routes. `VITE_API=live` switches to `fetch` with cookies and drops the mock, including its answer keys, out of the production bundle.

The screens cover the four entries (coded game, this-browser demo, judge preview, consented study), the level map, the copy desk (student cards, swaps, undo, redo, reset, goal check after a filing, worked-example steps), the four-field commit form, corrections, the front page, and star text. Study pages do not show the map or stars. The judge preview does not save stars.

## Where

- `web/index.html`, `web/vite.config.ts`, `web/src/main.tsx` — app shell. CSS is imported only from `main.tsx`. Vite root is the `web/` directory so `vite --config web/vite.config.ts` from the repo root finds the HTML. `/api` proxies to `TTH_API` or `http://127.0.0.1:8787`.
- `web/src/types.ts` — public route shapes. No answer keys.
- `web/src/fraction.ts`, `web/src/table.ts`, `web/src/selection.ts` — exact rate compare, desk moves, keyboard selection.
- `web/src/mock/` — 24 cases, grader, and the route router. Keys stay in this folder. `inviteHint.ts` is loaded only when the build is not `VITE_API=live`.
- `web/src/api/live.ts`, `web/src/api/createClient.ts` — live fetch, or the mock. A down server does not fall back to the mock.
- `web/src/ui/` — Shell, Home, consent, map, desk, study and game flow in `App.tsx`.
- `web/tests/pass1.test.ts` — pass 1.

## How it helps

Players can run the pilot and the game before the real server is connected. The mock enforces the same gates the UI will rely on: consent decline writes no row, case open before read, idempotent `request_id`, the 10-minute main deadline, hidden test solutions, front-page corrections released on the third story, judge stars left null, and coded stars kept on replay.

Demo completions go to `localStorage` under `two-true-headlines.demo.v0.4.2`. Unfinished demo runs and all coded progress stay in memory for the mock, so a refresh drops them. The live server is expected to persist coded progress.

Ship the pilot with `VITE_API=live`. A default build still contains the mock keys.

## Route bodies the server can match

Game session: `{ "action": "start" }`, `{ "action": "demo" }`, `{ "action": "judge_demo" }`, or `{ "action": "resume", "resume_code": "<18 chars>" }`. The resume code is returned only on `start`.

Start a run: `{ "puzzle_id", "request_id", "mode"?: "judge_demo" }`. Study and game events and responses use the field names in `web/src/types.ts`.

## Checks

`npx tsc -p web/tsconfig.json --noEmit` and `npx vitest run web` (16 tests). `npx vite build --config web/vite.config.ts` with `VITE_API=live` produced a bundle with no `PRIVATE_DO_NOT_SEND`, `minSwaps`, `answerKey`, or `pilot-invite`. Markup checks use `renderToStaticMarkup`. No browser session was available, so click-through on a phone or desktop window is still open.
