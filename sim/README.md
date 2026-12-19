# Strategy simulation

Run from the repository root with Node 24. Use only an isolated loopback service with fresh synthetic invitations and an empty database. Never use the public deployment or a human participant export.

- `npx vitest run sim --pool=threads` runs the contract tests, including one four-session block per bot on an HTTP fixture. It does not publish results.
- `npx tsc -p sim` checks this workspace in strict mode.
- `npm run sim` runs the full schedule and writes `sim/results/strategy_bots.md` only after all sessions and the paired admin export reconcile.

## Real API setup

For a test clock set SIM_HARNESS to the path of a local module exporting an async start(count) function. It starts the actual application with an isolated in-memory database, a seeded shuffle source and an injected clock. Return the Simulation fields from [run.ts](src/run.ts) plus an async close function. The runner advances that clock once to the latest available_at, after every core path. No clock manipulation is sent over HTTP.

For a separately running local instance instead supply SIM_URL, SIM_ADMIN_TOKEN, SIM_CONSENT_VERSION and SIM_CODES_FILE (UTF-8, one invitation per line). That mode waits for the real delayed gate. Keep secrets outside the repository. Both modes need a study close later than the final return.

Each block consumes four new invitations and checks both conditions crossed with both form orders. The full schedule uses 2,536 invitations. Random uses seeds 0–999 in each arm. The random swapper uses 100 seeds per arm, surface strategies use 50 and each other strategy covers both orders per arm. Use a fixed server shuffle seed for reproducible display positions. Only the pilot main case permits editor swaps. The six-puzzle planner checks are separate fixture tests.

The strategy module sees public case data and opaque options. The report uses server-recorded item scores, process measures and false alarms. The expected uniform private total is 12 of 36 because a comparison has two choices, an evidence row has three and each text field has four. Reported violations are instrument diagnostics. No simulated outcomes establish human learning.
