# Codex simulation and verification log

## Simulation pass 1 · 19 Dec 2026

[Certain] Six tests passed with the frozen manuscript and an isolated loopback HTTP fixture. The expert matched 24 keys using public prompts and opaque shuffled choices. Greedy planning took 2, 4, 4, 5, 7 and 9 swaps against minima 2, 4, 4, 5, 6 and 7. The HTTP test ran four complete paths, both arms and both form orders, with 52 commits, a controlled delayed gate, cookie resume and paired ZIP reporting. These are contract tests only. No real backend or human results are claimed.

The default Vitest process pool failed before running tests with spawn EPERM. Re-ran the same suite with threads. No packages installed.

```text
> npx vitest run sim --pool=threads
 RUN  v5.1.2 C:/Users/ankit/Downloads/super_hackathon/constructEd/two-true-headlines

 Test Files  2 passed (2)
      Tests  6 passed (6)
   Start at  13:39:39
   Duration  671ms (tests 68%, import 15%, transform 14%, worker 3%)

> npx tsc -p sim --pretty false
sim typecheck exit 0
```

codex: sim pass 1 green on fixtures. Real API run awaiting server factory with an isolated clock, invitations and admin export. Engine and backend pass 2 pending parent signals.
