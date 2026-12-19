# Two True Headlines: Data Model — DRAFT v0.4 (edited by codex)

This is the record contract for [architecture.md](architecture.md). JSON fields use the exact names below. Store timestamps as UTC instants with millisecond precision. Store durations in seconds unless the field specifies hours. No rounded percentage is authoritative.

## 1. Content and engine records

| Record | Fields and invariants |
|---|---|
| Pilot manifest | content_version, protocol_version, ordered forms A, B and D, main case ID, ordered transfer IDs and pilot settings including study_close_at in UTC. Freeze and retain each referenced version. Test cases belong to exactly one form. |
| Case | id, kind (build, transfer for any fixed game story, test), hypothetical (true), story (outlet, draftHeadline, context), programs (labels keyed A and B), levels (two or three ordered table groups with unique id and label, distinct from game levels), commit, answerKey, analysis. IDs are stable, never answer-bearing names in public payloads. |
| State | programs = [A, B], levels and cells. cells[program][level_id] is a Cell. No missing or extra rows. |
| Cell | size is a positive safe integer. passes is an integer from zero through size. Require safe integer sums. Failures = size − passes. |
| Build case | start is the original cells. goal has type reversal, winsEveryLevel A and winsOverall B. solutions is the generated server-only set of all valid pass vectors. min_swaps is the verified shortest distance. Only main-coaching has controlEnd, a full cells table whose passes match one complete member and whose sizes match start. Build has no fixed table. |
| Fixed case | table is immutable cells. No start, goal, controlEnd or solutions. A mediator is a fixed case with private splitVariable.postTreatment = true. Describe timing in the public story. |
| Move | program (A or B), passFrom and passTo (distinct level IDs). Exchange one pass from passFrom with one failure from passTo. |
| Case.commit | question, metric label, metric_kind (count or rate), private scope, focal row and limitation rationale. Generate headlineOptions and evidenceOptions using [levels §4](levels.md). Reject authored lists. Each option list is an ordered list of four labels, one keyed. Offer the two comparison choices and cell references derived from the table. |
| Commit | comparison (overall or by_level), numbers (two distinct references for one row), headline and limitation (zero-based indices in headlineOptions and evidenceOptions respectively after server normalization). Accept one complete A/B pair for the same level or overall row. Do not enforce consistency with comparison when validating, since the two fields are scored independently. Each reference is program.level_id or program.overall. Reserve overall and forbid dots in level IDs. Show passes and size when its row is visible. Do not force opening a hidden row as a condition of submitting a choice. |
| AnswerKey | Same four fields as Commit. Compare numbers as a set. Key references identify cells in the submitted table, including noncanonical wins. Use the private canonical indices from content.md, never display positions or rounded rates. |
| Analysis | Private case tags for reversal, overall-correct and mediator, plus misleading_headline_ids (all non-key headline indices on eligible cases) for false alarms. A structural reversal alone does not determine which comparison the question asks for. |

**Main fixture.** Case main-coaching has levels adv and fnd. The starting A cells are 7/10 and 26/40, B cells 30/40 and 7/10. The canonical controlEnd has A 9/10 and 24/40, B 32/40 and 5/10. Both preserve 33/50 and 37/50. The build key uses by_level with A.fnd and B.fnd plus the IDs for the descriptive headline and observational limitation in [content §2.1](content.md). Resolve those references on the actual winning table. Do not ask the grader to infer an individual treatment recommendation.

**Option mapping.** At enrollment store a separate random permutation for each case and option list. Associate each option with an opaque session-scoped token. Only the server can translate a submitted token to its canonical index. Preserve the mapping on refresh, reject foreign tokens and grade against canonical indices. Export canonical indices internally so the false-alarm rule is independent of display order.

**Public projection.** Allow only id, kind, hypothetical, story, program labels, levels, the applicable table or start, commit prompts/options and the public build objective. Worked practice alone receives controlEnd. Never serialize the private manifest, answerKey, solutions, analysis tags, internal goal results, worked explanation before commitment or the other arm’s state. Join scores to the frozen version on the server.

## 2. Pilot SQLite constraints

| Table | Required fields and constraints |
|---|---|
| assignment_blocks | Primary key (block, slot), condition and form_order. Unique (block, condition, form_order). Shuffle the Cartesian product editor/worked_example × A_B/B_A per block. |
| sessions | id primary key, participant_code_hash unique, consent_version, consent_at, content_version, protocol_version, block, slot, test_order_json, created_at, main_deadline_at, incomplete_at, incomplete_reason, post_done_at and delayed_done_at. Unique (block, slot) references assignment_blocks. Derive condition and form_order by that join. Store one shuffled permutation of each form’s case IDs in test_order_json. Completion times nullable until reached. Set main_deadline_at once at first main case_open plus 600 seconds. Require incomplete_at and incomplete_reason together or both null. A terminal incomplete record excludes post_done_at and delayed_done_at. No raw participant code. |
| options | Primary key (session_id, case_id, field, display_position). Each token and each canonical index occurs once per list. Store both on the corresponding row. |
| events | Primary key (session_id, seq). Store phase, case_id, ts, type, payload and request_id. Foreign key to sessions. Sequence increases by one globally within session from 1. Use sequence to order equal timestamps. |
| responses | Primary key (session_id, phase, case_id). Store submit_seq referencing the same session’s commit_submit event, commit_json, item_scores, total, opened_breakdown and submitted_at. One accepted submission per step. |
| receipts | Primary key (session_id, request_id). Store canonical request digest and original receipt for idempotent event and response writes. No participant secrets. |

Use foreign keys and append-only events and responses. Derive the next step from the frozen manifest, stored test orders and accepted responses. Valid stored phases are pre, practice, post and delayed. Valid form_id values are A, B, D or empty for practice (main followed by the three transfers). A_B means pre A and post B. B_A reverses them. No pilot rows for public demos.

## 3. Pilot event types and replay

- Client actions: case_open, move (Move), undo, redo, reset, breakdown_open and hint_request. Moves and history operations are editor main only. Breakdown starts closed on all fixed tables. Log the first opening even when the learner immediately closes it.
- Server records each accepted action with server ts. For an invalid move record move_rejected with reason instead of move. For an allowed hint_request record hint_shown with its approved ID. Never accept these derived events from the client.
- Mark goal_met as an internal flag on the first action that reaches the goal, including history navigation. It shares the triggering timestamp and sequence. Do not append a separate event that leaks success through a sequence jump. Never return the flag before commitment. Use attempt_rejected for a complete unsuccessful build attempt and commit_submit for the single final structured Commit. Never copy free text into event payloads.
- Filter by session, phase and case before computing metrics. Count move events as moves, move_rejected as rejected_moves, reset as resets and hint_shown as hints. Undo and redo do not erase usage or count as new swaps. seconds_on_case spans first case_open to commit_submit. moves_to_goal counts accepted swaps through first goal_met, null if absent. seconds_to_goal spans first case_open to first goal_met and stays null if absent. opened_breakdown requires a breakdown_open before submit_seq. Unfinished cases lack a final duration.

## 4. Pilot export and analysis

The paired admin archive contains export.csv and enrollment.csv from one snapshot. In export.csv include one row per accepted response. Export these ordered fields with a header.

```text
session_id,condition,form_order,content_version,protocol_version,phase,form_id,case_id,comparison,numbers,headline,limitation,score_comparison,score_numbers,score_headline,score_limitation,total,is_reversal,is_overall_correct,is_mediator,false_alarm,opened_breakdown,seconds_on_case,seconds_to_goal,moves_to_goal,moves,rejected_moves,resets,hints,hours_since_post
```

- Use the opaque session_id for pairing. No code, hash, cookie, free text, token or contact data. CSV-escape fields and use controlled IDs. Encode numbers as the two references in program order separated by a vertical bar. Use 0/1 flags and empty fields for unavailable or inapplicable measures.
- Each score column is binary. total is the sum. Determine false_alarm only on eligible overall-correct test cases (a2, b2 and d2), once per response if by_level or a misleading headline was selected. T2 may use this same rule for practice feedback only. Keep mediator results identifiable. Report breakdown seeking on test cases only. hours_since_post is the session’s actual delay on delayed rows only.
- Reconstruct logs server-side before exporting. The analysis CSV contains choices and results, not a raw event stream. Attach responses to the enrollment denominator below. Publish only de-identified summaries and consented trajectories with fresh display labels.

### Enrollment and status extract

In enrollment.csv emit exactly one row per consented session, even with no events or responses. Use the same opaque session_id as export.csv. Exclude unused invitations, declined consent, secrets, contact data, free text and all game records.

```text
session_id,condition,form_order,content_version,protocol_version,snapshot_at,status,main_deadline_at,incomplete_at,incomplete_reason,post_done_at,delayed_done_at,accepted_count
```

Use UTC instants, empty missing values and the same snapshot_at throughout. Compute status as of that instant.

- **complete** requires all delayed submissions. **waiting** means post completed and delayed access is still locked. Once eligible, a pending or partial delayed form is **active** during collection. At study close report **delayed_missing** for a post completer without a complete delayed form. Retain their immediate data.
- **incomplete** is terminal for unfinished core sessions. A missed main deadline gives main_timeout at main_deadline_at if that occurs by study close. Otherwise an unfinished core at study close gives core_incomplete at study_close_at. Never infer voluntary withdrawal from silence. Before either condition, a core session is **active**, even with zero responses.
- Start analysis from enrollment and left join accepted responses. Verify unique session IDs in enrollment, consistent assignments and versions, no orphan responses, and accepted_count equal to the number of response rows per session. Count people once per arm, distinguish pending from terminal attrition and report reasons. Exclude incomplete and unpaired records from gains. No zero filling. Do not publish individual timestamps.

## 5. Game manifest and progress

The private game manifest has content_version and ordered game levels. Each has level_id, name and ordered puzzles. Each puzzle has puzzle_id, ordered case_ids and hint policy. IDs are unique within their namespace. Use [levels §§1–3](levels.md) as the mapping. The first four levels have three single-case puzzles apiece. The final has one puzzle with three case IDs. Never include test cases. Keep the six build minima private. Publish names and puzzle IDs separately from story projections.

| Coded game record | Constraints |
|---|---|
| game_players | player_id primary key, unique game_code_hash. No participant links. |
| game_runs | run_id primary key, player_id, content_version, puzzle_id. One active run per player, version and puzzle. Derive current story from the accepted prefix. |
| game_events, game_options, game_responses, game_receipts | Separate equivalents of the study records keyed by run_id instead of session_id, without phase. Bind each action and option to its story. Persist shuffled tokens, first opens, hint usage, accepted commits and ordered actions across restarts. For run creation store player-scoped request IDs and receipts. |
| game_progress | Primary key (player_id, content_version, puzzle_id). Reference the first completed run for this player and puzzle. Store right_call, on_your_own, looked_first as booleans. Insert once alongside last acceptance. A zero-star row still means complete. |

Game actions follow §3 except any build allows editing and approved hints. Compute stars only from completed story logs. Derive totals and unlocks from completed puzzle IDs for the current version. A replay never overwrites a first award.

For the public demo use localStorage key two-true-headlines.demo.<content_version> with completed puzzle IDs mapped to the three booleans. Save after a completion receipt. Validate known IDs, prerequisite chain and field types on load. Ignore corrupt or obsolete records. If storage is denied, continue in memory with a visible warning. Never save study data, game codes, tokens or keys there. The server never trusts this map as coded progress.
