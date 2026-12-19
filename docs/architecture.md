# Two True Headlines: Architecture — DRAFT v0.4 (edited by codex)

> **OVERRIDE (19 Dec, user decision):** [timeline.md](timeline.md) v0.4 is authoritative for schedule and stage order. Parallel workstreams, submission on **20 Dec**, two passes per part plus two on the integrated build before any pilot. `study_close_at` stays open after the submission snapshot so the delayed form can still be completed.

**Order:** engine → content → backend → pilot tooling → UI. This is a design contract, not an implementation. The [data model](data_model.md) defines all records and [features](features.md) defines behavior.

## 1. Engine contract

Pure TypeScript, no I/O, randomness, wall clock, database or model. All operations leave their inputs unchanged. Content and routes validate data at the boundary. The engine still rejects impossible transitions.

| Operation | Inputs and result |
|---|---|
| initialState(case) | Use the case’s levels and start (build) or table (fixed) as State.cells. Require two or three groups shared by A and B. Labels stay in the case. |
| rates(state) | perLevel[program][level] and overall[program] are fractions with n = passes and d = size, summed before division for overall. Preserve original counts. Compare with exact integer cross-products, using BigInt internally if needed. JSON carries safe integers only. |
| applyMove(state, move) | Return ok and new state, or failure with unknown_program, unknown_level, same_level, no_pass or no_failure. One program per move, any distinct ordered pair of groups. Reject extra fields including a second program at the boundary. |
| checkGoal(state, goal) | Return met, perLevel keyed by level ID, and overallHolds. All required comparisons must hold strictly. Only for build states. |
| renderOptions(case) | Produce headlineOptions and evidenceOptions from [levels §4](levels.md), with metric and aliases only. No answer flags, data values or ordering randomness. |
| awardStars(puzzle, results) | On complete game results return right_call, on_your_own and looked_first booleans per [levels §5](levels.md). Require first accepted scores, hint counts, opening flags and build moves_to_goal with manifest minima. |
| unlockedLevels(manifest, completions) | Return the first level and each successive level whose predecessors are complete for this version. Ignore star totals. |
| scoreCommit(commit, answerKey) | Return items keyed by comparison, numbers, headline, limitation (each zero or one) and their sum total. The caller checks references against the authoritative table first. |
| selectHint(state, history) | Return a reviewed hint ID or null. The server controls phase and availability. |
| replay(case, condition, events) | Fold accepted actions in sequence. Return current state and undo/redo stacks. For all six builds replay any legal group pair. For the worked main commit use controlEnd as the cells of the scored state. Fixed cases in both conditions use table. Rejected attempts never change state. |
| metrics(events) | For one ordered case log including first-goal flags, return moves, rejected_moves, resets, hints, seconds_on_case, moves_to_goal, seconds_to_goal and opened_breakdown. Use the event definitions in [data_model.md](data_model.md). |

The browser may preview legal changes, never decide the score. Route handlers, validators and verification fixtures share the same engine. Independent checks must use a separate calculation.

## 2. Components and deployment

| Directory | Responsibility |
|---|---|
| engine/ | Dependency-free runtime. Vitest examples and fast-check properties. |
| content/ | Private cases, answer keys, versioned manifest, validation and generated solution sets. Never serve this directory as static assets. |
| server/ | Node 22, Express and better-sqlite3. Serve the production web build and API on one origin. |
| analysis/ | TypeScript CSV analysis, toy data and scripted sessions. No rendering. |
| web/ | Vite and React. Implement after pilot tooling passes twice. |

Use npm workspaces. Keep one writable service instance with a persistent SQLite volume, foreign keys enabled, migrations before serving and a restart/restore check before recruitment data is stored. Render/Fly choice remains open. An ephemeral filesystem cannot host the pilot. Pin the content and protocol versions through the final return. Never publish live pilot storage, exports, secrets or withheld keys in the public demo or repository during collection.

## 3. Protocol and access

Study order is consent → pre → practice (main then T1–T3) → post → delayed → complete. The manifest sets form membership, mandatory transfer order, form order mapping and timing rules. Post uses the other form. Delayed uses its own form. Shuffle cases within each test form once at enrollment and persist those orders. The game and anonymous demo use a separate manifest without test forms or study enrollment.

Issue a private high-entropy participant code before enrollment and reject codes outside the invitation list. Use that code to resume via POST. Return a session ID plus a secure, HttpOnly, same-site session cookie bound to it. IDs are identifiers, not credentials. Reject missing authorization, foreign sessions, cross-origin writes, invalid data, unknown fields, excessive payloads and out-of-order access. Limit repeated requests and omit codes, tokens and free text from logs. Do not put credentials in URLs. Admin reads require a separate environment-supplied bearer token. Use HTTPS and no-store for study responses. The enrollment allowlist contains only code hashes.

## 4. Route contract

All study routes except session creation require the session cookie. All writes use JSON. Validate exact shapes. Reject malformed requests with 400, unauthorized/forbidden access with 401/403, unknown resources with 404, stale or conflicting writes with 409 and excessive bodies with 413.

| Method and route | Request → result |
|---|---|
| GET /api/health | Liveness only, no study data. |
| POST /api/sessions | participant_code, consent_version and consent_accepted → create or resume the same session, set cookie, return session_id, condition and form_order. Require affirmative consent for new enrollment. Allocate the next unused slot in a single write transaction. |
| GET /api/sessions/:id/next | Verify cookie ownership. Return status (active, waiting, incomplete, delayed_missing or complete), current phase, form_id, case_id, last_seq and available_at when waiting. Include main_deadline_at during timed practice. When incomplete return the terminal reason and time without a playable case. No writes or allocation. |
| GET /api/cases/:id | Current case only. Return the public projection, replayed state and last_seq. Return stable shuffled choices with opaque tokens. Never expose canonical option positions. Never return answer keys, derived flags or future cases. |
| POST /api/events | phase, case_id, expected_seq, request_id, actions → last_seq and authoritative state. Require case_open first. Validate batch against replayed state. Record rejected legal-shape moves without applying them. Reject malformed batches atomically. |
| POST /api/responses | phase, case_id, expected_seq, request_id, commit (comparison, numbers, headline and limitation with tokens for both option fields) → receipt with last_seq and next status. Reject client score fields. Only an accepted practice response may return correction data. For guided transfers return only the shared practice explanation after acceptance. Never return test scores, private keys or answer indices. |
| GET /api/export.zip | Admin bearer header only. Read enrollment and accepted responses in one SQLite snapshot at one server time. Return export.csv and enrollment.csv together per the [CSV contract](data_model.md). Refuse inconsistent snapshots. |

## 5. Transaction and feedback boundaries

- For event batches and response writes, bind session, phase, case and request ID. Look up an exact retry **before** checking phase or sequence. Return its original receipt without a second action. Reuse with different content conflicts. Serialize writes, verify expected_seq against the session log and check current step, condition and version. Re-fetch next and state on conflict.
- Use last_seq = 0 before the first action. The first case_open starts the timer. Refresh is a read. Reopening cannot reset elapsed time. During any interactive build run checkGoal after each successful move, undo, redo or reset and record the first transition into goal internally. Do not return goal flags or explanatory feedback until a complete commit attempt. Worked practice presents the same start and a fixed validated end table, with no swaps or hints.
- Translate offered option tokens back to private content indices on the server before grading. On a complete editor attempt outside the goal, append attempt_rejected, keep the case active and return a neutral retry receipt without a score or solution. Only an accepted attempt appends commit_submit, stores the structured choices and item scores, and advances the step. These writes, the receipt and completion timestamps share one transaction. Do not count a timeout or abandoned case as a correct or zero-scored response.
- After the last post response, offer a generic return URL and instructions to reuse the code. Until post_done_at plus 48 hours, next returns waiting and the server refuses delayed reads and writes. Measure delay from post completion to first delayed case_open. Complete only after the final delayed submission.
- The control and editor have the same scheduled practice budget. Freeze the time budget and order for all three transfers before the first session. Disable hints for both study arms. The study never uses AI scoring.

### Main practice cutoff

Both study arms have 10 minutes from the first server-recorded main case_open. Require that event before exposing the main table or walkthrough. Opening the page again, resetting, inactivity and disconnects never restart the clock. Use the case ID from next to post case_open before the first main GET. The first open receipt carries main_deadline_at. The rule applies only to main practice.

After authentication and exact receipt lookup, take one UTC timestamp inside the serialized write transaction before grading. A new main submission must be accepted strictly before main_deadline_at. A goal alone does not count. At or after the deadline, with no accepted main commit, record incomplete with reason main_timeout effective at the deadline. Commit this transition even when rejecting the new action with 409. Never append a response, grade, solution or next step for a timeout. A prior acceptance survives the cutoff. An exact retry returns its original receipt even if the network lost it. Replaying an earlier action receipt cannot reactivate a session.

Derive expiry on every read, resume and export even if the browser never reconnects. Persist the same terminal state on the next write or study close. For incomplete sessions refuse new case reads and actions. Preserve accepted work. At study_close_at reject new enrollment and new study actions, return delayed_missing for post completers without a full delayed form, record unfinished core sessions as incomplete and retain post completers for immediate analysis. See [status rules](data_model.md). No public demo or game deadline.

## 6. Game routes and storage

Keep the study API above isolated. Game calls use the same validation, option tokens, replay and idempotency rules with their own cookie, run sequence and database records. Reject study credentials. No study code, condition or phase in game requests.

| Route | Contract |
|---|---|
| POST /api/game/sessions | Start a coded game and display a new high-entropy resume code once, exchange an existing code for a game cookie, or start an anonymous demo. Never reuse a pilot session. |
| GET /api/game/map | Coded players receive the versioned public level map, saved completions, stars and active runs. Demo receives the public map only. Omit keys, minima, goals reached and solutions. |
| POST /api/game/runs | Accept puzzle_id and request_id. Optional mode judge_demo is anonymous only and restricted to L2-1. Start a separate preview with normal commit feedback, no saved stars, unlock or progress writes. For ordinary runs check unlock for coded players. Start or resume an unfinished run, or replay a completed puzzle without changing first awards. Return run_id, last_seq and current projected story. |
| GET /api/game/runs/:id | Check run ownership and return the current story, stable options, replayed table and last_seq. Do not reveal earlier final-story corrections until completion. |
| POST /api/game/runs/:id/events | Accept case_id, expected_seq, request_id and actions. Apply the study action checks using game permissions. Only builds allow moves or approved hints. |
| POST /api/game/runs/:id/responses | Accept case_id, expected_seq, request_id and commit. Grade the replayed table. Return a neutral retry if the goal fails. For unfinished finals return only a receipt and next story. On completion return corrections and stars. Atomically save first coded completion and receipt. |

Demo runs use temporary server memory for grading. Keep completed progress only in localStorage. Show a warning before starting that expiry loses unfinished work. An expired demo run restarts only the unfinished puzzle. A judge preview never changes localStorage or server progress. Local unlocks are for convenience and cannot grant study or coded access. A coded run persists across restarts. Level selection never bypasses a study step.
