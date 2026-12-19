import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

export type Db = DatabaseSync;

export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS assignment_blocks (
  block INTEGER NOT NULL,
  slot INTEGER NOT NULL CHECK (slot BETWEEN 1 AND 4),
  condition TEXT NOT NULL CHECK (condition IN ('editor', 'worked_example')),
  form_order TEXT NOT NULL CHECK (form_order IN ('A_B', 'B_A')),
  PRIMARY KEY (block, slot),
  UNIQUE (block, condition, form_order)
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  participant_code_hash TEXT NOT NULL UNIQUE,
  consent_version TEXT NOT NULL,
  consent_at INTEGER NOT NULL,
  content_version TEXT NOT NULL,
  protocol_version TEXT NOT NULL,
  block INTEGER NOT NULL,
  slot INTEGER NOT NULL,
  test_order_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  main_deadline_at INTEGER,
  incomplete_at INTEGER,
  incomplete_reason TEXT CHECK (incomplete_reason IN ('main_timeout', 'core_incomplete')),
  post_done_at INTEGER,
  delayed_done_at INTEGER,
  FOREIGN KEY (block, slot) REFERENCES assignment_blocks(block, slot),
  CHECK ((incomplete_at IS NULL) = (incomplete_reason IS NULL)),
  CHECK (incomplete_at IS NULL OR (post_done_at IS NULL AND delayed_done_at IS NULL))
);

CREATE TABLE IF NOT EXISTS options (
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  case_id TEXT NOT NULL,
  field TEXT NOT NULL CHECK (field IN ('headline', 'limitation')),
  display_position INTEGER NOT NULL CHECK (display_position BETWEEN 0 AND 3),
  token TEXT NOT NULL,
  canonical_index INTEGER NOT NULL CHECK (canonical_index BETWEEN 0 AND 3),
  PRIMARY KEY (session_id, case_id, field, display_position),
  UNIQUE (session_id, case_id, field, token),
  UNIQUE (session_id, case_id, field, canonical_index)
);

CREATE TABLE IF NOT EXISTS events (
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  phase TEXT NOT NULL CHECK (phase IN ('pre', 'practice', 'post', 'delayed')),
  case_id TEXT NOT NULL,
  ts INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN (
    'case_open', 'move', 'move_rejected', 'undo', 'redo', 'reset',
    'breakdown_open', 'hint_shown', 'attempt_rejected', 'commit_submit'
  )),
  payload TEXT NOT NULL DEFAULT '{}',
  request_id TEXT NOT NULL,
  goal_met INTEGER NOT NULL DEFAULT 0 CHECK (goal_met IN (0, 1)),
  PRIMARY KEY (session_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_events_case
  ON events (session_id, phase, case_id, seq);

CREATE TABLE IF NOT EXISTS responses (
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  phase TEXT NOT NULL CHECK (phase IN ('pre', 'practice', 'post', 'delayed')),
  case_id TEXT NOT NULL,
  submit_seq INTEGER NOT NULL,
  commit_json TEXT NOT NULL,
  item_scores TEXT NOT NULL,
  total INTEGER NOT NULL CHECK (total BETWEEN 0 AND 4),
  opened_breakdown INTEGER NOT NULL CHECK (opened_breakdown IN (0, 1)),
  submitted_at INTEGER NOT NULL,
  PRIMARY KEY (session_id, phase, case_id),
  FOREIGN KEY (session_id, submit_seq) REFERENCES events (session_id, seq)
);

CREATE TABLE IF NOT EXISTS receipts (
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  request_id TEXT NOT NULL,
  digest TEXT NOT NULL,
  receipt_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (session_id, request_id)
);

CREATE TABLE IF NOT EXISTS game_players (
  player_id TEXT PRIMARY KEY,
  game_code_hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS game_runs (
  run_id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES game_players(player_id) ON DELETE CASCADE,
  content_version TEXT NOT NULL,
  puzzle_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'completed')),
  created_at INTEGER NOT NULL,
  completed_at INTEGER,
  last_seq INTEGER NOT NULL DEFAULT 0
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_game_active_run
  ON game_runs (player_id, content_version, puzzle_id)
  WHERE status = 'active';

CREATE TABLE IF NOT EXISTS game_events (
  run_id TEXT NOT NULL REFERENCES game_runs(run_id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  case_id TEXT NOT NULL,
  ts INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN (
    'case_open', 'move', 'move_rejected', 'undo', 'redo', 'reset',
    'breakdown_open', 'hint_shown', 'attempt_rejected', 'commit_submit'
  )),
  payload TEXT NOT NULL DEFAULT '{}',
  request_id TEXT NOT NULL,
  goal_met INTEGER NOT NULL DEFAULT 0 CHECK (goal_met IN (0, 1)),
  PRIMARY KEY (run_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_game_events_case
  ON game_events (run_id, case_id, seq);

CREATE TABLE IF NOT EXISTS game_options (
  run_id TEXT NOT NULL REFERENCES game_runs(run_id) ON DELETE CASCADE,
  case_id TEXT NOT NULL,
  field TEXT NOT NULL CHECK (field IN ('headline', 'limitation')),
  display_position INTEGER NOT NULL CHECK (display_position BETWEEN 0 AND 3),
  token TEXT NOT NULL,
  canonical_index INTEGER NOT NULL CHECK (canonical_index BETWEEN 0 AND 3),
  PRIMARY KEY (run_id, case_id, field, display_position),
  UNIQUE (run_id, case_id, field, token),
  UNIQUE (run_id, case_id, field, canonical_index)
);

CREATE TABLE IF NOT EXISTS game_responses (
  run_id TEXT NOT NULL REFERENCES game_runs(run_id) ON DELETE CASCADE,
  case_id TEXT NOT NULL,
  submit_seq INTEGER NOT NULL,
  commit_json TEXT NOT NULL,
  item_scores TEXT NOT NULL,
  total INTEGER NOT NULL CHECK (total BETWEEN 0 AND 4),
  opened_breakdown INTEGER NOT NULL CHECK (opened_breakdown IN (0, 1)),
  submitted_at INTEGER NOT NULL,
  PRIMARY KEY (run_id, case_id),
  FOREIGN KEY (run_id, submit_seq) REFERENCES game_events (run_id, seq)
);

CREATE TABLE IF NOT EXISTS game_receipts (
  run_id TEXT NOT NULL REFERENCES game_runs(run_id) ON DELETE CASCADE,
  request_id TEXT NOT NULL,
  digest TEXT NOT NULL,
  receipt_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (run_id, request_id)
);

CREATE TABLE IF NOT EXISTS game_run_requests (
  player_id TEXT NOT NULL REFERENCES game_players(player_id) ON DELETE CASCADE,
  request_id TEXT NOT NULL,
  digest TEXT NOT NULL,
  response_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, request_id)
);

CREATE TABLE IF NOT EXISTS game_progress (
  player_id TEXT NOT NULL REFERENCES game_players(player_id) ON DELETE CASCADE,
  content_version TEXT NOT NULL,
  puzzle_id TEXT NOT NULL,
  right_call INTEGER NOT NULL CHECK (right_call IN (0, 1)),
  on_your_own INTEGER NOT NULL CHECK (on_your_own IN (0, 1)),
  looked_first INTEGER NOT NULL CHECK (looked_first IN (0, 1)),
  completed_at INTEGER NOT NULL,
  run_id TEXT NOT NULL REFERENCES game_runs(run_id),
  PRIMARY KEY (player_id, content_version, puzzle_id)
);
`;

export function openDatabase(path: string): Db {
  if (path !== ":memory:") {
    mkdirSync(dirname(path), { recursive: true });
  }
  const db = new DatabaseSync(path);
  if (path !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
  }
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA_SQL);
  return db;
}

export class TransactionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TransactionError";
  }
}

/** Run `fn` inside a serialized write transaction (`BEGIN IMMEDIATE`). */
export function writeTransaction<T>(db: Db, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    // A terminal timeout transition must survive the rejected action that
    // triggered it (architecture.md §5). Callers mark such errors explicitly.
    if ((err as { commitOnError?: boolean } | null)?.commitOnError === true) {
      try {
        db.exec("COMMIT");
      } catch {
        db.exec("ROLLBACK");
      }
    } else {
      try {
        db.exec("ROLLBACK");
      } catch {
        // ignore rollback failures; the original error is what matters
      }
    }
    throw err;
  }
}

/** Run `fn` inside a read transaction to obtain one SQLite snapshot. */
export function readTransaction<T>(db: Db, fn: () => T): T {
  db.exec("BEGIN");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // ignore
    }
    throw err;
  }
}

export function json<T>(text: string): T {
  return JSON.parse(text) as T;
}
