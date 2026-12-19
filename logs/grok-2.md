# grok-2 pass 1 — S5 UI

Date: 2026-12-19. Directory: `web/` only, plus this log.

## Commands

```
npx tsc -p web/tsconfig.json --noEmit
```

Output: `TypeScript: No errors found` (exit 0).

```
npx vitest run web
```

JSON reporter (`.vitest/json/output.json`): 5 suites, 16 tests, 16 passed, 0 failed.

- compares rates by cross-multiplication
- keeps program totals when a pass moves
- counts the main desk and rejects the weak-tier tie (121 states, 11 wins, shortest 2, tie 9/31 rejected)
- matches the other build puzzles (clinics 441/28, bootcamps 441/46, documented wins at `minSwaps`)
- creates no row when consent is declined
- assigns each block a permutation of the four cells
- hides keys, keeps tokens opaque, and separates the two arms
- retries an accepted filing after the deadline and rejects a new late filing
- gives both arms the same transfer explanation and withholds test solutions
- keeps judge stars empty and coded stars stable (zero-star L2-1 still unlocks L3; replay keeps the first stars)
- holds front-page corrections until the third story
- leaves demo progress on the client
- keeps option text free of digits
- reuses a filing id only for the same commit and sequence
- selects a pass and a failure from the keyboard
- renders the four paths, a hidden goal, and a closed breakdown

```
$env:VITE_API = "live"; npx vite build --config web/vite.config.ts
```

Exit 0. Chunks: `index.html`, `index-ogNiPKia.css` 1.82 kB, `live-*.js` 1.21 kB, `index-*.js` 249.70 kB. A scan of `web/dist/assets` found none of `PRIVATE_DO_NOT_SEND`, `minSwaps`, `pilot-invite`, `answerKey`, or `Centre A`.

## Contract notes for the server

Mock game session body: `action` is `start`, `resume` (with `resume_code`), `demo`, or `judge_demo`. Run body: `puzzle_id`, `request_id`, optional `mode: "judge_demo"`. Cookies: `tth_study` and `tth_game`. Live client sends the same JSON with `credentials: "include"`. No fallback from live to mock.

Mock limits: coded and study state is in memory (refresh loses it). Demo completions use `localStorage` key `two-true-headlines.demo.v0.4.2`. Assignment is a seeded permutation per block of four, not `Math.random`. Clock defaults to `2026-12-19T12:00:00.000Z`. Study close defaults to `2026-12-27T23:59:59.000Z`.

## Not verified in a browser

No local browser tool was available. Screen checks are static markup plus the mock route tests. Phone layout and real focus order still need a window.
