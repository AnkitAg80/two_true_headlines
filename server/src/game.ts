import type { AppContext } from "./context.js";
import {
  buildPublicCaseView,
  makeWireCorrection,
  type WireEventResult,
  type WireResponseResult,
} from "./wire.js";
import type {
  Case,
  Commit,
  DemoRunBucket,
  EngineEvent,
  GameEventRow,
  GameOptionRow,
  GamePuzzle,
  GameResponseRow,
  GameRunRow,
  Move,
  Program,
  StarAward,
  State,
  StoredEventType,
  StoryResult,
} from "./types.js";
import {
  HttpError,
  iso,
  randomId,
  randomToken,
  requestDigest,
  sha256Hex,
  shuffleWith,
} from "./util.js";
import { writeTx } from "./study.js";

export type GameIdentity =
  | { kind: "coded"; player_id: string }
  | { kind: "demo"; demo_session_id: string; mode: "demo" | "judge_demo" };

export interface GameEventsRequest {
  case_id: string;
  expected_seq: number;
  request_id: string;
  actions: (
    | { type: "case_open" | "undo" | "redo" | "reset" | "breakdown_open" | "hint_request" }
    | { type: "move"; program: Program; passFrom: string; passTo: string }
  )[];
}

export interface GameResponseRequest {
  case_id: string;
  expected_seq: number;
  request_id: string;
  commit: {
    comparison: "overall" | "by_level";
    numbers: [string, string];
    headline: string;
    limitation: string;
  };
}

function findPuzzle(ctx: AppContext, puzzleId: string): GamePuzzle | null {
  for (const lvl of ctx.content.manifest.game.levels) {
    for (const p of lvl.puzzles) {
      if (p.puzzle_id === puzzleId) return p;
    }
  }
  return null;
}

function gameEngineEvents(rows: readonly GameEventRow[]): EngineEvent[] {
  return rows.map((r) => {
    const payload = JSON.parse(r.payload) as Record<string, unknown>;
    const ev: EngineEvent = {
      seq: r.seq,
      ts: r.ts,
      type: r.type,
      goalMet: r.goal_met === 1,
    };
    if (r.type === "move" || r.type === "move_rejected") {
      ev.move = {
        program: String(payload.program) as Program,
        passFrom: String(payload.passFrom),
        passTo: String(payload.passTo),
      };
      if (r.type === "move_rejected") ev.reason = String(payload.reason ?? "");
    } else if (r.type === "hint_shown") {
      ev.hintId = String(payload.hint_id ?? "");
    }
    return ev;
  });
}

function pruneExpiredDemoRuns(ctx: AppContext, now: number): void {
  const ttl = ctx.config.demoRunTtlMs;
  for (const [runId, bucket] of ctx.demo.runs.entries()) {
    if (now - bucket.last_activity_at >= ttl) {
      ctx.demo.runs.delete(runId);
    }
  }
}

function generateOptionsForRows(
  ctx: AppContext,
  caseIds: readonly string[],
  emit: (caseId: string, field: "headline" | "limitation", pos: number, token: string, canonical: number) => void,
): void {
  for (const caseId of caseIds) {
    const kase = ctx.content.cases.get(caseId);
    if (!kase) throw new HttpError(500, "content_missing_case");
    for (const field of ["headline", "limitation"] as const) {
      const order = shuffleWith([0, 1, 2, 3], ctx.rng);
      const used = new Set<string>();
      order.forEach((canonical, pos) => {
        let token = randomToken(9);
        while (used.has(token)) token = randomToken(9);
        used.add(token);
        emit(caseId, field, pos, token, canonical);
      });
    }
  }
}

function projectOptionsFromRows(
  ctx: AppContext,
  caseId: string,
  rows: readonly GameOptionRow[],
): { headline: { token: string; text: string }[]; limitation: { token: string; text: string }[] } {
  const kase = ctx.content.cases.get(caseId);
  if (!kase) throw new HttpError(500, "content_missing_case");
  const rendered = ctx.engine.renderOptions(kase);
  const headline: { token: string; text: string }[] = [];
  const limitation: { token: string; text: string }[] = [];
  for (const row of rows) {
    if (row.case_id !== caseId) continue;
    if (row.field === "headline") {
      headline[row.display_position] = {
        token: row.token,
        text: rendered.headlineOptions[row.canonical_index] ?? "",
      };
    } else {
      limitation[row.display_position] = {
        token: row.token,
        text: rendered.evidenceOptions[row.canonical_index] ?? "",
      };
    }
  }
  return { headline: headline.filter(Boolean), limitation: limitation.filter(Boolean) };
}

function normalizeAndValidateRefs(kase: Case, numbers: readonly [string, string]): [string, string] {
  if (numbers[0] === numbers[1]) throw new HttpError(400, "invalid_numbers");
  const levelIds = new Set(kase.levels.map((l) => l.id));
  const parsed: { program: Program; row: string; ref: string }[] = [];
  for (const ref of numbers) {
    const match = /^([AB])\.([^.]+)$/.exec(ref);
    if (!match) throw new HttpError(400, "invalid_reference");
    const program = match[1] as Program;
    const row = match[2] as string;
    if (row !== "overall" && !levelIds.has(row)) throw new HttpError(400, "invalid_reference");
    parsed.push({ program, row, ref });
  }
  const a = parsed.find((p) => p.program === "A");
  const b = parsed.find((p) => p.program === "B");
  if (!a || !b || a.row !== b.row) throw new HttpError(400, "invalid_numbers");
  return [a.ref, b.ref];
}

function computePuzzleStars(
  ctx: AppContext,
  puzzle: GamePuzzle,
  events: readonly GameEventRow[],
  responses: readonly GameResponseRow[],
): StarAward {
  const results: StoryResult[] = puzzle.case_ids.map((caseId) => {
    const resp = responses.find((r) => r.case_id === caseId);
    const caseEvs = gameEngineEvents(events.filter((e) => e.case_id === caseId));
    const m = ctx.engine.metrics(caseEvs);
    const kase = ctx.content.cases.get(caseId);
    let goalReached: boolean | undefined;
    if (kase && kase.kind === "build") {
      const replay = ctx.engine.replay(kase, "editor", caseEvs);
      goalReached = ctx.engine.checkGoal(replay.state, kase.goal).met;
    }
    return {
      case_id: caseId,
      first_score: resp ? resp.total : null,
      hints: m.hints,
      opened_breakdown: m.opened_breakdown,
      moves_to_goal: kase && kase.kind === "build" ? m.moves_to_goal : null,
      ...(goalReached !== undefined ? { goal_reached: goalReached } : {}),
    };
  });
  return ctx.engine.awardStars(puzzle, results);
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------

export type GameSessionBody =
  | { action: "start" }
  | { action: "resume"; resume_code: string }
  | { action: "demo" }
  | { action: "judge_demo" };

export function startOrResumeGameSession(
  ctx: AppContext,
  body: GameSessionBody,
): { identity: GameIdentity; response: { player_id: string; mode: "coded" | "demo" | "judge_demo"; resume_code: string | null } } {
  if (body.action === "demo" || body.action === "judge_demo") {
    const demoId = randomId(16);
    const mode = body.action;
    ctx.demo.demo_sessions.set(demoId, mode);
    return {
      identity: { kind: "demo", demo_session_id: demoId, mode },
      response: {
        player_id: demoId,
        mode,
        resume_code: null,
      },
    };
  }

  return writeTx(ctx, () => {
    const now = ctx.now();
    if (body.action === "resume") {
      const hash = sha256Hex(body.resume_code);
      const existing = ctx.db
        .prepare(`SELECT player_id FROM game_players WHERE game_code_hash = ?`)
        .get(hash) as unknown as { player_id: string } | undefined;
      if (!existing) throw new HttpError(401, "unknown_code");
      return {
        identity: { kind: "coded", player_id: existing.player_id },
        response: {
          player_id: existing.player_id,
          mode: "coded",
          resume_code: null,
        },
      };
    }

    const playerId = randomId(16);
    const resumeCode = randomToken(18);
    const hash = sha256Hex(resumeCode);
    ctx.db
      .prepare(`INSERT INTO game_players (player_id, game_code_hash, created_at) VALUES (?, ?, ?)`)
      .run(playerId, hash, now);
    return {
      identity: { kind: "coded", player_id: playerId },
      response: {
        player_id: playerId,
        mode: "coded",
        resume_code: resumeCode, // displayed once
      },
    };
  });
}

// ---------------------------------------------------------------------------
// Public Map
// ---------------------------------------------------------------------------

export function getGameMap(ctx: AppContext, identity: GameIdentity | null): Record<string, unknown> {
  const manifest = ctx.content.manifest.game;
  const clientSide = !identity || identity.kind === "demo";

  if (clientSide) {
    return {
      content_version: manifest.content_version,
      progress_source: "client",
      levels: manifest.levels.map((lvl) => ({
        level_id: lvl.level_id,
        name: lvl.name,
        puzzles: lvl.puzzles.map((p) => {
          const firstCase = ctx.content.cases.get(p.case_ids[0] ?? "");
          return {
            puzzle_id: p.puzzle_id,
            title: firstCase?.story.outlet ?? p.puzzle_id,
            locked: null,
            complete: null,
            stars: null,
            active: false,
          };
        }),
      })),
    };
  }

  const progressRows = ctx.db
    .prepare(
      `SELECT puzzle_id, right_call, on_your_own, looked_first
       FROM game_progress WHERE player_id = ? AND content_version = ?`,
    )
    .all(identity.player_id, manifest.content_version) as unknown as {
    puzzle_id: string;
    right_call: number;
    on_your_own: number;
    looked_first: number;
  }[];

  const progressByPuzzle = new Map<string, { right_call: boolean; on_your_own: boolean; looked_first: boolean }>();
  for (const r of progressRows) {
    progressByPuzzle.set(r.puzzle_id, {
      right_call: r.right_call === 1,
      on_your_own: r.on_your_own === 1,
      looked_first: r.looked_first === 1,
    });
  }
  const unlockedLevels = new Set(
    ctx.engine.unlockedLevels(manifest, {
      content_version: manifest.content_version,
      puzzle_ids: [...progressByPuzzle.keys()],
    }),
  );

  const activePuzzleIds = new Set(
    (
      ctx.db
        .prepare(
          `SELECT puzzle_id FROM game_runs
           WHERE player_id = ? AND content_version = ? AND status = 'active'`,
        )
        .all(identity.player_id, manifest.content_version) as unknown as { puzzle_id: string }[]
    ).map((r) => r.puzzle_id),
  );

  return {
    content_version: manifest.content_version,
    progress_source: "server",
    levels: manifest.levels.map((lvl) => ({
      level_id: lvl.level_id,
      name: lvl.name,
      puzzles: lvl.puzzles.map((p) => {
        const firstCase = ctx.content.cases.get(p.case_ids[0] ?? "");
        const award = progressByPuzzle.get(p.puzzle_id) ?? null;
        return {
          puzzle_id: p.puzzle_id,
          title: firstCase?.story.outlet ?? p.puzzle_id,
          locked: !unlockedLevels.has(lvl.level_id),
          complete: award !== null,
          stars: award,
          active: activePuzzleIds.has(p.puzzle_id),
        };
      }),
    })),
  };
}

// ---------------------------------------------------------------------------
// Runs (start / resume / replay / judge_demo)
// ---------------------------------------------------------------------------

function buildRunProjection(
  ctx: AppContext,
  puzzle: GamePuzzle,
  run: GameRunRow,
  events: readonly GameEventRow[],
  options: readonly GameOptionRow[],
  responses: readonly GameResponseRow[],
  _isJudgeDemo: boolean,
): Record<string, unknown> {
  const acceptedIds = new Set(responses.map((r) => r.case_id));
  const currentCaseId =
    puzzle.case_ids.find((id) => !acceptedIds.has(id)) ?? puzzle.case_ids[puzzle.case_ids.length - 1]!;
  const kase = ctx.content.cases.get(currentCaseId) as Case;
  const caseEvents = gameEngineEvents(events.filter((e) => e.case_id === currentCaseId));
  const replay = ctx.engine.replay(kase, "editor", caseEvents);
  const projectedOptions = projectOptionsFromRows(ctx, currentCaseId, options);

  return {
    run_id: run.run_id,
    puzzle_id: puzzle.puzzle_id,
    last_seq: run.last_seq,
    story_index: puzzle.case_ids.indexOf(currentCaseId),
    story_count: puzzle.case_ids.length,
    case: buildPublicCaseView({
      kase,
      table: replay.state.cells,
      controlEnd: null,
      headlineOptions: projectedOptions.headline.map((o) => ({ token: o.token, label: o.text })),
      evidenceOptions: projectedOptions.limitation.map((o) => ({ token: o.token, label: o.text })),
      lastSeq: run.last_seq,
      interactive: kase.kind === "build" && run.status === "active",
      hintsEnabled: puzzle.hint_policy === "enabled" && kase.kind === "build",
    }),
  };
}

export function createOrResumeRun(
  ctx: AppContext,
  identity: GameIdentity,
  body: { puzzle_id: string; request_id: string; mode?: "judge_demo" },
): Record<string, unknown> {
  const puzzle = findPuzzle(ctx, body.puzzle_id);
  if (!puzzle) throw new HttpError(404, "unknown_puzzle");

  if (body.mode === "judge_demo") {
    if (identity.kind !== "demo" || identity.mode !== "judge_demo") {
      throw new HttpError(403, "judge_demo_anonymous_only");
    }
    if (puzzle.puzzle_id !== "L2-1") {
      throw new HttpError(403, "judge_demo_l2_1_only");
    }
  } else if (identity.kind === "demo" && identity.mode === "judge_demo") {
    throw new HttpError(403, "judge_demo_l2_1_only");
  }

  const digest = requestDigest({
    kind: "game_run_create",
    puzzle_id: body.puzzle_id,
    mode: body.mode ?? "normal",
  });

  if (identity.kind === "demo") {
    const now = ctx.now();
    pruneExpiredDemoRuns(ctx, now);
    const reqKey = `${identity.demo_session_id}|${body.request_id}`;
    const prev = ctx.demo.run_requests.get(reqKey);
    if (prev) {
      if (prev.digest !== digest) throw new HttpError(409, "request_id_conflict");
      return JSON.parse(prev.response_json) as Record<string, unknown>;
    }
    const runId = randomId(16);
    const optRows: GameOptionRow[] = [];
    generateOptionsForRows(ctx, puzzle.case_ids, (caseId, field, pos, token, canonical) => {
      optRows.push({
        run_id: runId,
        case_id: caseId,
        field,
        display_position: pos,
        token,
        canonical_index: canonical,
      });
    });
    const bucket: DemoRunBucket = {
      run_id: runId,
      player_id: identity.demo_session_id,
      demo_session_id: identity.demo_session_id,
      content_version: ctx.content.manifest.content_version,
      puzzle_id: puzzle.puzzle_id,
      status: "active",
      created_at: now,
      completed_at: null,
      last_seq: 0,
      judge_demo: body.mode === "judge_demo",
      last_activity_at: now,
      events: [],
      options: optRows,
      responses: [],
    };
    ctx.demo.runs.set(runId, bucket);
    const view = buildRunProjection(ctx, puzzle, bucket, [], optRows, [], bucket.judge_demo);
    ctx.demo.run_requests.set(reqKey, { digest, response_json: JSON.stringify(view) });
    return view;
  }

  // Coded player path (persisted in SQLite)
  return writeTx(ctx, () => {
    const prev = ctx.db
      .prepare(`SELECT digest, response_json FROM game_run_requests WHERE player_id = ? AND request_id = ?`)
      .get(identity.player_id, body.request_id) as unknown as { digest: string; response_json: string } | undefined;
    if (prev) {
      if (prev.digest !== digest) throw new HttpError(409, "request_id_conflict");
      return JSON.parse(prev.response_json) as Record<string, unknown>;
    }

    const manifest = ctx.content.manifest.game;
    const progressRows = ctx.db
      .prepare(`SELECT puzzle_id FROM game_progress WHERE player_id = ? AND content_version = ?`)
      .all(identity.player_id, manifest.content_version) as unknown as { puzzle_id: string }[];
    const unlocked = new Set(
      ctx.engine.unlockedLevels(manifest, {
        content_version: manifest.content_version,
        puzzle_ids: progressRows.map((r) => r.puzzle_id),
      }),
    );
    const owningLevel = manifest.levels.find((l) => l.puzzles.some((p) => p.puzzle_id === puzzle.puzzle_id));
    if (!owningLevel || !unlocked.has(owningLevel.level_id)) {
      throw new HttpError(403, "puzzle_locked");
    }

    // Resume unfinished run if one exists
    const active = ctx.db
      .prepare(
        `SELECT * FROM game_runs WHERE player_id = ? AND content_version = ? AND puzzle_id = ? AND status = 'active'`,
      )
      .get(identity.player_id, manifest.content_version, puzzle.puzzle_id) as unknown as GameRunRow | undefined;

    const now = ctx.now();
    let run: GameRunRow;
    if (active) {
      run = active;
    } else {
      const runId = randomId(16);
      ctx.db
        .prepare(
          `INSERT INTO game_runs (run_id, player_id, content_version, puzzle_id, status, created_at, completed_at, last_seq)
           VALUES (?, ?, ?, ?, 'active', ?, NULL, 0)`,
        )
        .run(runId, identity.player_id, manifest.content_version, puzzle.puzzle_id, now);
      const insertOpt = ctx.db.prepare(
        `INSERT INTO game_options (run_id, case_id, field, display_position, token, canonical_index)
         VALUES (?, ?, ?, ?, ?, ?)`,
      );
      generateOptionsForRows(ctx, puzzle.case_ids, (caseId, field, pos, token, canonical) => {
        insertOpt.run(runId, caseId, field, pos, token, canonical);
      });
      run = {
        run_id: runId,
        player_id: identity.player_id,
        content_version: manifest.content_version,
        puzzle_id: puzzle.puzzle_id,
        status: "active",
        created_at: now,
        completed_at: null,
        last_seq: 0,
      };
    }

    const events = ctx.db
      .prepare(`SELECT * FROM game_events WHERE run_id = ? ORDER BY seq ASC`)
      .all(run.run_id) as unknown as GameEventRow[];
    const options = ctx.db
      .prepare(`SELECT * FROM game_options WHERE run_id = ? ORDER BY field ASC, display_position ASC`)
      .all(run.run_id) as unknown as GameOptionRow[];
    const responses = ctx.db
      .prepare(`SELECT * FROM game_responses WHERE run_id = ? ORDER BY submit_seq ASC`)
      .all(run.run_id) as unknown as GameResponseRow[];

    const view = buildRunProjection(ctx, puzzle, run, events, options, responses, false);
    ctx.db
      .prepare(
        `INSERT INTO game_run_requests (player_id, request_id, digest, response_json, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(identity.player_id, body.request_id, digest, JSON.stringify(view), now);
    return view;
  });
}

export function getGameRunView(
  ctx: AppContext,
  identity: GameIdentity,
  runId: string,
): Record<string, unknown> {
  if (identity.kind === "demo") {
    const now = ctx.now();
    pruneExpiredDemoRuns(ctx, now);
    const bucket = ctx.demo.runs.get(runId);
    if (!bucket) throw new HttpError(404, "run_not_found");
    if (bucket.demo_session_id !== identity.demo_session_id) throw new HttpError(403, "foreign_run");
    bucket.last_activity_at = now;
    const puzzle = findPuzzle(ctx, bucket.puzzle_id)!;
    return buildRunProjection(ctx, puzzle, bucket, bucket.events, bucket.options, bucket.responses, bucket.judge_demo);
  }

  const run = ctx.db
    .prepare(`SELECT * FROM game_runs WHERE run_id = ?`)
    .get(runId) as unknown as GameRunRow | undefined;
  if (!run) throw new HttpError(404, "run_not_found");
  if (run.player_id !== identity.player_id) throw new HttpError(403, "foreign_run");
  const puzzle = findPuzzle(ctx, run.puzzle_id)!;
  const events = ctx.db
    .prepare(`SELECT * FROM game_events WHERE run_id = ? ORDER BY seq ASC`)
    .all(runId) as unknown as GameEventRow[];
  const options = ctx.db
    .prepare(`SELECT * FROM game_options WHERE run_id = ? ORDER BY field ASC, display_position ASC`)
    .all(runId) as unknown as GameOptionRow[];
  const responses = ctx.db
    .prepare(`SELECT * FROM game_responses WHERE run_id = ? ORDER BY submit_seq ASC`)
    .all(runId) as unknown as GameResponseRow[];
  return buildRunProjection(ctx, puzzle, run, events, options, responses, false);
}

// ---------------------------------------------------------------------------
// Events & Responses (shared logic over SQLite or in-memory demo bucket)
// ---------------------------------------------------------------------------

interface MutableRunStore {
  run: GameRunRow;
  events: GameEventRow[];
  options: GameOptionRow[];
  responses: GameResponseRow[];
  isJudgeDemo: boolean;
  isDemo: boolean;
  appendEvent: (ev: GameEventRow) => void;
  appendResponse: (resp: GameResponseRow) => void;
  updateRun: (status: "active" | "completed", lastSeq: number, completedAt: number | null) => void;
  getReceipt: (reqId: string) => { digest: string; receipt_json: string } | null;
  saveReceipt: (reqId: string, digest: string, receipt: Record<string, unknown>, now: number) => void;
  maybeInsertFirstProgress: (stars: StarAward, now: number) => void;
}

function handleEventsOnStore(
  ctx: AppContext,
  store: MutableRunStore,
  req: GameEventsRequest,
): Record<string, unknown> {
  const digest = requestDigest({
    kind: "game_events",
    run_id: store.run.run_id,
    case_id: req.case_id,
    expected_seq: req.expected_seq,
    actions: req.actions,
  });
  const prev = store.getReceipt(req.request_id);
  if (prev) {
    if (prev.digest !== digest) throw new HttpError(409, "request_id_conflict");
    return JSON.parse(prev.receipt_json) as Record<string, unknown>;
  }
  const puzzle = findPuzzle(ctx, store.run.puzzle_id)!;
  const acceptedIds = new Set(store.responses.map((r) => r.case_id));
  const currentCaseId = puzzle.case_ids.find((id) => !acceptedIds.has(id));
  if (acceptedIds.has(req.case_id)) {
    throw new HttpError(409, "already_accepted", {
      status: store.run.status,
      next_case_id: currentCaseId ?? null,
      last_seq: store.run.last_seq,
    });
  }
  if (store.run.status !== "active") throw new HttpError(409, "run_completed");
  if (!currentCaseId || currentCaseId !== req.case_id) throw new HttpError(409, "wrong_case");
  if (req.expected_seq !== store.run.last_seq) {
    throw new HttpError(409, "stale_sequence", { last_seq: store.run.last_seq });
  }
  if (req.actions.length === 0) throw new HttpError(400, "empty_actions");

  const kase = ctx.content.cases.get(currentCaseId)!;
  const now = ctx.now();
  const caseEvents = store.events.filter((e) => e.case_id === currentCaseId);
  const replay = ctx.engine.replay(kase, "editor", gameEngineEvents(caseEvents));
  let state: State = replay.state;
  const undoStack: State[] = [...replay.undo];
  const redoStack: State[] = [...replay.redo];
  let opened = caseEvents.some((e) => e.type === "case_open");
  let breakdownOpened = caseEvents.some((e) => e.type === "breakdown_open");
  let goalRecorded = caseEvents.some((e) => e.goal_met === 1);
  const shownHintIds = caseEvents
    .filter((e) => e.type === "hint_shown")
    .map((e) => String((JSON.parse(e.payload) as Record<string, unknown>).hint_id ?? ""));

  let seq = store.run.last_seq;
  const results: { seq: number; type: string; applied: boolean; reason?: string; hint?: { id: string; text: string } }[] = [];
  const isBuild = kase.kind === "build";
  const hintsAllowed = isBuild && puzzle.hint_policy === "enabled";

  const checkAndFlagGoal = (): boolean => {
    if (!isBuild || goalRecorded || kase.kind !== "build") return false;
    if (ctx.engine.checkGoal(state, kase.goal).met) {
      goalRecorded = true;
      return true;
    }
    return false;
  };

  for (const action of req.actions) {
    if (action.type === "case_open") {
      if (opened) {
        results.push({ seq, type: "case_open", applied: false });
        continue;
      }
      opened = true;
      seq += 1;
      store.appendEvent({ run_id: store.run.run_id, seq, case_id: currentCaseId, ts: now, type: "case_open", payload: "{}", request_id: req.request_id, goal_met: 0 });
      results.push({ seq, type: "case_open", applied: true });
      continue;
    }
    if (!opened) throw new HttpError(409, "case_open_required");

    if (action.type === "move") {
      if (!isBuild) throw new HttpError(409, "action_not_permitted");
      const move: Move = { program: action.program, passFrom: action.passFrom, passTo: action.passTo };
      const res = ctx.engine.applyMove(state, move);
      seq += 1;
      if (res.ok) {
        undoStack.push(structuredClone(state));
        redoStack.length = 0;
        state = res.state;
        const gm = checkAndFlagGoal();
        store.appendEvent({ run_id: store.run.run_id, seq, case_id: currentCaseId, ts: now, type: "move", payload: JSON.stringify(move), request_id: req.request_id, goal_met: gm ? 1 : 0 });
        results.push({ seq, type: "move", applied: true });
      } else {
        store.appendEvent({ run_id: store.run.run_id, seq, case_id: currentCaseId, ts: now, type: "move_rejected", payload: JSON.stringify({ ...move, reason: res.reason }), request_id: req.request_id, goal_met: 0 });
        results.push({ seq, type: "move_rejected", applied: false, reason: res.reason });
      }
      continue;
    }

    if (action.type === "undo" || action.type === "redo" || action.type === "reset") {
      if (!isBuild) throw new HttpError(409, "action_not_permitted");
      if (action.type === "undo") {
        const prevState = undoStack.pop();
        if (!prevState) throw new HttpError(409, "undo_unavailable");
        redoStack.push(structuredClone(state));
        state = prevState;
      } else if (action.type === "redo") {
        const nextState = redoStack.pop();
        if (!nextState) throw new HttpError(409, "redo_unavailable");
        undoStack.push(structuredClone(state));
        state = nextState;
      } else {
        state = ctx.engine.initialState(kase);
        undoStack.length = 0;
        redoStack.length = 0;
      }
      seq += 1;
      const gm = checkAndFlagGoal();
      store.appendEvent({ run_id: store.run.run_id, seq, case_id: currentCaseId, ts: now, type: action.type, payload: "{}", request_id: req.request_id, goal_met: gm ? 1 : 0 });
      results.push({ seq, type: action.type, applied: true });
      continue;
    }

    if (action.type === "breakdown_open") {
      if (isBuild) throw new HttpError(409, "action_not_permitted");
      if (breakdownOpened) {
        results.push({ seq, type: "breakdown_open", applied: false });
        continue;
      }
      breakdownOpened = true;
      seq += 1;
      store.appendEvent({ run_id: store.run.run_id, seq, case_id: currentCaseId, ts: now, type: "breakdown_open", payload: "{}", request_id: req.request_id, goal_met: 0 });
      results.push({ seq, type: "breakdown_open", applied: true });
      continue;
    }

    if (action.type === "hint_request") {
      if (!hintsAllowed) throw new HttpError(409, "hints_disabled");
      const nextHint = ctx.engine.selectHint(state, shownHintIds);
      if (!nextHint) {
        results.push({ seq, type: "hint_request", applied: false, reason: "no_more_hints" });
        continue;
      }
      const hintObj = typeof nextHint === "string" ? { id: nextHint, text: nextHint } : nextHint;
      shownHintIds.push(hintObj.id);
      seq += 1;
      store.appendEvent({ run_id: store.run.run_id, seq, case_id: currentCaseId, ts: now, type: "hint_shown", payload: JSON.stringify({ hint_id: hintObj.id }), request_id: req.request_id, goal_met: 0 });
      results.push({ seq, type: "hint_shown", applied: true, hint: hintObj });
      continue;
    }

    throw new HttpError(400, "invalid_action");
  }

  store.updateRun("active", seq, null);
  const lastHint = results.filter((r) => r.type === "hint_shown" && r.hint).at(-1)?.hint ?? null;
  const receipt: WireEventResult = {
    last_seq: seq,
    state: state.cells,
    rejected: results
      .filter((r) => r.type === "move_rejected" && r.reason)
      .map((r) => ({ reason: r.reason! })),
    hint: lastHint ? { id: lastHint.id, text: lastHint.text } : null,
    main_deadline_at: null,
  };
  store.saveReceipt(req.request_id, digest, receipt as unknown as Record<string, unknown>, now);
  return receipt as unknown as Record<string, unknown>;
}

function handleResponseOnStore(
  ctx: AppContext,
  store: MutableRunStore,
  req: GameResponseRequest,
): Record<string, unknown> {
  const digest = requestDigest({
    kind: "game_response",
    run_id: store.run.run_id,
    case_id: req.case_id,
    expected_seq: req.expected_seq,
    commit: req.commit,
  });
  const prev = store.getReceipt(req.request_id);
  if (prev) {
    if (prev.digest !== digest) throw new HttpError(409, "request_id_conflict");
    return JSON.parse(prev.receipt_json) as Record<string, unknown>;
  }
  const puzzle = findPuzzle(ctx, store.run.puzzle_id)!;
  const acceptedIds = new Set(store.responses.map((r) => r.case_id));
  const currentCaseId = puzzle.case_ids.find((id) => !acceptedIds.has(id));
  if (acceptedIds.has(req.case_id)) {
    throw new HttpError(409, "already_accepted", {
      status: store.run.status,
      next_case_id: currentCaseId ?? null,
      last_seq: store.run.last_seq,
    });
  }
  if (store.run.status !== "active") throw new HttpError(409, "run_completed");
  if (!currentCaseId || currentCaseId !== req.case_id) throw new HttpError(409, "wrong_case");
  if (req.expected_seq !== store.run.last_seq) {
    throw new HttpError(409, "stale_sequence", { last_seq: store.run.last_seq });
  }

  const kase = ctx.content.cases.get(currentCaseId)!;
  const caseEvents = store.events.filter((e) => e.case_id === currentCaseId);
  if (!caseEvents.some((e) => e.type === "case_open")) throw new HttpError(409, "case_open_required");

  const hOpt = store.options.find(
    (o) => o.case_id === currentCaseId && o.field === "headline" && o.token === req.commit.headline,
  );
  const lOpt = store.options.find(
    (o) => o.case_id === currentCaseId && o.field === "limitation" && o.token === req.commit.limitation,
  );
  if (!hOpt) throw new HttpError(400, "invalid_option_token", { field: "headline" });
  if (!lOpt) throw new HttpError(400, "invalid_option_token", { field: "limitation" });

  const normalizedNums = normalizeAndValidateRefs(kase, req.commit.numbers);
  const canonical: Commit = {
    comparison: req.commit.comparison,
    numbers: normalizedNums,
    headline: hOpt.canonical_index,
    limitation: lOpt.canonical_index,
  };

  const now = ctx.now();
  const replay = ctx.engine.replay(kase, "editor", gameEngineEvents(caseEvents));
  const gradedState = replay.state;

  if (kase.kind === "build" && !ctx.engine.checkGoal(gradedState, kase.goal).met) {
    const seq = store.run.last_seq + 1;
    store.appendEvent({
      run_id: store.run.run_id,
      seq,
      case_id: currentCaseId,
      ts: now,
      type: "attempt_rejected",
      payload: "{}",
      request_id: req.request_id,
      goal_met: 0,
    });
    store.updateRun("active", seq, null);
    const receipt: WireResponseResult = {
      last_seq: seq,
      outcome: "retry",
      message: "This table is not ready to file. Change the desk and submit again.",
      correction: null,
      corrections: null,
      stars: null,
      next_case_id: null,
    };
    store.saveReceipt(req.request_id, digest, receipt as unknown as Record<string, unknown>, now);
    return receipt as unknown as Record<string, unknown>;
  }

  const score = ctx.engine.scoreCommit(canonical, kase.answerKey);
  const seq = store.run.last_seq + 1;
  store.appendEvent({
    run_id: store.run.run_id,
    seq,
    case_id: currentCaseId,
    ts: now,
    type: "commit_submit",
    payload: JSON.stringify(canonical),
    request_id: req.request_id,
    goal_met: 0,
  });
  const openedBreakdown = caseEvents.some((e) => e.type === "breakdown_open" && e.seq < seq) ? 1 : 0;
  const resp: GameResponseRow = {
    run_id: store.run.run_id,
    case_id: currentCaseId,
    submit_seq: seq,
    commit_json: JSON.stringify(canonical),
    item_scores: JSON.stringify({
      comparison: score.comparison,
      numbers: score.numbers,
      headline: score.headline,
      limitation: score.limitation,
    }),
    total: score.total,
    opened_breakdown: openedBreakdown,
    submitted_at: now,
  };
  store.appendResponse(resp);

  const allAccepted = store.responses.map((r) => r.case_id);
  const done = puzzle.case_ids.every((id) => allAccepted.includes(id));

  if (!done) {
    // Unfinished multi-story final: withhold ALL corrections until final commit!
    store.updateRun("active", seq, null);
    const nextCaseId = puzzle.case_ids.find((id) => !allAccepted.includes(id))!;
    const receipt: WireResponseResult = {
      last_seq: seq,
      outcome: "accepted",
      message: "Story filed. Corrections stay hidden until the last story is filed.",
      correction: null,
      corrections: null,
      stars: null,
      next_case_id: nextCaseId,
    };
    store.saveReceipt(req.request_id, digest, receipt as unknown as Record<string, unknown>, now);
    return receipt as unknown as Record<string, unknown>;
  }

  store.updateRun("completed", seq, now);
  const stars = computePuzzleStars(ctx, puzzle, store.events, store.responses);
  if (!store.isJudgeDemo && !store.isDemo) {
    store.maybeInsertFirstProgress(stars, now);
  }

  const builtCorrections = puzzle.case_ids.map((cid) => {
    const c = ctx.content.cases.get(cid)!;
    const ce = gameEngineEvents(store.events.filter((e) => e.case_id === cid));
    const replayed = ctx.engine.replay(c, "editor", ce);
    const originalCells = c.kind === "build" ? c.start : c.table;
    return makeWireCorrection(ctx, c, originalCells, replayed.state.cells);
  });

  const receipt: WireResponseResult = {
    last_seq: seq,
    outcome: "accepted",
    message: "Puzzle filed.",
    correction: builtCorrections.length === 1 ? builtCorrections[0]! : null,
    corrections: builtCorrections.length > 1 ? builtCorrections : null,
    stars: store.isJudgeDemo ? null : stars,
    next_case_id: null,
  };
  store.saveReceipt(req.request_id, digest, receipt as unknown as Record<string, unknown>, now);
  return receipt as unknown as Record<string, unknown>;
}

function makeDemoStoreAdapter(ctx: AppContext, bucket: DemoRunBucket): MutableRunStore {
  return {
    run: bucket,
    events: bucket.events,
    options: bucket.options,
    responses: bucket.responses,
    isJudgeDemo: bucket.judge_demo,
    isDemo: true,
    appendEvent: (ev) => bucket.events.push(ev),
    appendResponse: (resp) => bucket.responses.push(resp),
    updateRun: (status, lastSeq, completedAt) => {
      bucket.status = status;
      bucket.last_seq = lastSeq;
      bucket.completed_at = completedAt;
      bucket.last_activity_at = ctx.now();
    },
    getReceipt: (reqId) => ctx.demo.receipts.get(`${bucket.run_id}|${reqId}`) ?? null,
    saveReceipt: (reqId, digest, receipt) => {
      ctx.demo.receipts.set(`${bucket.run_id}|${reqId}`, { digest, receipt_json: JSON.stringify(receipt) });
    },
    maybeInsertFirstProgress: () => undefined,
  };
}

function makeCodedStoreAdapter(ctx: AppContext, run: GameRunRow): MutableRunStore {
  const events = ctx.db
    .prepare(`SELECT * FROM game_events WHERE run_id = ? ORDER BY seq ASC`)
    .all(run.run_id) as unknown as GameEventRow[];
  const options = ctx.db
    .prepare(`SELECT * FROM game_options WHERE run_id = ? ORDER BY field ASC, display_position ASC`)
    .all(run.run_id) as unknown as GameOptionRow[];
  const responses = ctx.db
    .prepare(`SELECT * FROM game_responses WHERE run_id = ? ORDER BY submit_seq ASC`)
    .all(run.run_id) as unknown as GameResponseRow[];

  return {
    run,
    events,
    options,
    responses,
    isJudgeDemo: false,
    isDemo: false,
    appendEvent: (ev) => {
      ctx.db
        .prepare(
          `INSERT INTO game_events (run_id, seq, case_id, ts, type, payload, request_id, goal_met)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(ev.run_id, ev.seq, ev.case_id, ev.ts, ev.type, ev.payload, ev.request_id, ev.goal_met);
      events.push(ev);
    },
    appendResponse: (resp) => {
      ctx.db
        .prepare(
          `INSERT INTO game_responses (run_id, case_id, submit_seq, commit_json, item_scores, total, opened_breakdown, submitted_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          resp.run_id,
          resp.case_id,
          resp.submit_seq,
          resp.commit_json,
          resp.item_scores,
          resp.total,
          resp.opened_breakdown,
          resp.submitted_at,
        );
      responses.push(resp);
    },
    updateRun: (status, lastSeq, completedAt) => {
      ctx.db
        .prepare(`UPDATE game_runs SET status = ?, last_seq = ?, completed_at = ? WHERE run_id = ?`)
        .run(status, lastSeq, completedAt, run.run_id);
      run.status = status;
      run.last_seq = lastSeq;
      run.completed_at = completedAt;
    },
    getReceipt: (reqId) => {
      const row = ctx.db
        .prepare(`SELECT digest, receipt_json FROM game_receipts WHERE run_id = ? AND request_id = ?`)
        .get(run.run_id, reqId) as unknown as { digest: string; receipt_json: string } | undefined;
      return row ?? null;
    },
    saveReceipt: (reqId, digest, receipt, now) => {
      ctx.db
        .prepare(
          `INSERT INTO game_receipts (run_id, request_id, digest, receipt_json, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .run(run.run_id, reqId, digest, JSON.stringify(receipt), now);
    },
    maybeInsertFirstProgress: (stars, now) => {
      // Preserve first award forever on replay (INSERT OR IGNORE)
      ctx.db
        .prepare(
          `INSERT OR IGNORE INTO game_progress (player_id, content_version, puzzle_id, right_call, on_your_own, looked_first, completed_at, run_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          run.player_id,
          run.content_version,
          run.puzzle_id,
          stars.right_call ? 1 : 0,
          stars.on_your_own ? 1 : 0,
          stars.looked_first ? 1 : 0,
          now,
          run.run_id,
        );
    },
  };
}

export function processGameEvents(
  ctx: AppContext,
  identity: GameIdentity,
  runId: string,
  req: GameEventsRequest,
): Record<string, unknown> {
  if (identity.kind === "demo") {
    pruneExpiredDemoRuns(ctx, ctx.now());
    const bucket = ctx.demo.runs.get(runId);
    if (!bucket) throw new HttpError(404, "run_not_found");
    if (bucket.demo_session_id !== identity.demo_session_id) throw new HttpError(403, "foreign_run");
    return handleEventsOnStore(ctx, makeDemoStoreAdapter(ctx, bucket), req);
  }
  return writeTx(ctx, () => {
    const run = ctx.db.prepare(`SELECT * FROM game_runs WHERE run_id = ?`).get(runId) as unknown as GameRunRow | undefined;
    if (!run) throw new HttpError(404, "run_not_found");
    if (run.player_id !== identity.player_id) throw new HttpError(403, "foreign_run");
    return handleEventsOnStore(ctx, makeCodedStoreAdapter(ctx, run), req);
  });
}

export function processGameResponse(
  ctx: AppContext,
  identity: GameIdentity,
  runId: string,
  req: GameResponseRequest,
): Record<string, unknown> {
  if (identity.kind === "demo") {
    pruneExpiredDemoRuns(ctx, ctx.now());
    const bucket = ctx.demo.runs.get(runId);
    if (!bucket) throw new HttpError(404, "run_not_found");
    if (bucket.demo_session_id !== identity.demo_session_id) throw new HttpError(403, "foreign_run");
    return handleResponseOnStore(ctx, makeDemoStoreAdapter(ctx, bucket), req);
  }
  return writeTx(ctx, () => {
    const run = ctx.db.prepare(`SELECT * FROM game_runs WHERE run_id = ?`).get(runId) as unknown as GameRunRow | undefined;
    if (!run) throw new HttpError(404, "run_not_found");
    if (run.player_id !== identity.player_id) throw new HttpError(403, "foreign_run");
    return handleResponseOnStore(ctx, makeCodedStoreAdapter(ctx, run), req);
  });
}
