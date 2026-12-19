import type { AppContext } from "./context.js";
import {
  caseExplanation,
  parseInstant,
  type LoadedContent,
} from "./content.js";
import {
  buildPublicCaseView,
  makeWireCorrection,
  overallOnlyCells,
  type WireEventResult,
  type WirePublicCaseView,
  type WireResponseResult,
} from "./wire.js";
import type { Db } from "./db.js";
import {
  HttpError,
  handledError,
  iso,
  randomId,
  randomToken,
  requestDigest,
  sha256Hex,
  shuffleWith,
} from "./util.js";
import type {
  BuildCase,
  Case,
  Cells,
  Commit,
  Condition,
  EngineEvent,
  FormOrder,
  Move,
  NextInfo,
  Program,
  ResponseRow,
  SessionStatus,
  State,
  StoredEventRow,
  StoredEventType,
  StudyForm,
  StudyPhase,
  StudySessionRow,
  StudyStep,
} from "./types.js";

export const PHASES: readonly StudyPhase[] = ["pre", "practice", "post", "delayed"];

export interface ClientAction {
  type: "case_open" | "undo" | "redo" | "reset" | "breakdown_open" | "hint_request";
  program?: Program;
  passFrom?: string;
  passTo?: string;
}

export interface EventsRequest {
  phase: StudyPhase;
  case_id: string;
  expected_seq: number;
  request_id: string;
  actions: ParsedAction[];
}

export type ParsedAction =
  | { type: "case_open" | "undo" | "redo" | "reset" | "breakdown_open" | "hint_request" }
  | { type: "move"; program: Program; passFrom: string; passTo: string };

export interface ResponseCommitInput {
  comparison: "overall" | "by_level";
  numbers: [string, string];
  headline: string;
  limitation: string;
}

export interface ResponseRequest {
  phase: StudyPhase;
  case_id: string;
  expected_seq: number;
  request_id: string;
  commit: ResponseCommitInput;
}

// ---------------------------------------------------------------------------
// Rows and helpers
// ---------------------------------------------------------------------------

export function getSessionRow(db: Db, sessionId: string): StudySessionRow | null {
  const row = db
    .prepare(
      `SELECT s.*, ab.condition AS condition, ab.form_order AS form_order
       FROM sessions s
       JOIN assignment_blocks ab ON ab.block = s.block AND ab.slot = s.slot
       WHERE s.id = ?`,
    )
    .get(sessionId) as unknown as StudySessionRow | undefined;
  return row ?? null;
}

export function getLastSeq(db: Db, sessionId: string): number {
  const row = db
    .prepare(`SELECT COALESCE(MAX(seq), 0) AS last_seq FROM events WHERE session_id = ?`)
    .get(sessionId) as unknown as { last_seq: number };
  return Number(row.last_seq);
}

export function getResponses(db: Db, sessionId: string): ResponseRow[] {
  return db
    .prepare(`SELECT * FROM responses WHERE session_id = ? ORDER BY submit_seq ASC`)
    .all(sessionId) as unknown as ResponseRow[];
}

export function getEventsForCase(
  db: Db,
  sessionId: string,
  phase: StudyPhase,
  caseId: string,
): StoredEventRow[] {
  return db
    .prepare(
      `SELECT * FROM events WHERE session_id = ? AND phase = ? AND case_id = ? ORDER BY seq ASC`,
    )
    .all(sessionId, phase, caseId) as unknown as StoredEventRow[];
}

export function getSessionTestOrder(session: StudySessionRow): Record<StudyForm, string[]> {
  const parsed = JSON.parse(session.test_order_json) as Record<StudyForm, string[]>;
  return {
    A: [...(parsed.A ?? [])],
    B: [...(parsed.B ?? [])],
    D: [...(parsed.D ?? [])],
  };
}

export function formsForSession(session: StudySessionRow): {
  pre: "A" | "B";
  post: "A" | "B";
  delayed: "D";
} {
  const pre = session.form_order === "A_B" ? "A" : "B";
  const post = session.form_order === "A_B" ? "B" : "A";
  return { pre, post, delayed: "D" };
}

export function buildSteps(session: StudySessionRow, manifest: LoadedContent["manifest"]): StudyStep[] {
  const order = getSessionTestOrder(session);
  const forms = formsForSession(session);
  const steps: StudyStep[] = [];
  const pushPhase = (phase: StudyPhase, formId: "" | StudyForm, ids: string[]) => {
    ids.forEach((caseId, i) => {
      steps.push({
        phase,
        form_id: formId,
        case_id: caseId,
        step_index: i,
        step_count: ids.length,
        is_main: phase === "practice" && caseId === manifest.main_case_id,
        is_test: phase !== "practice",
      });
    });
  };
  pushPhase("pre", forms.pre, order[forms.pre] ?? []);
  pushPhase("practice", "", [...manifest.practice_ids]);
  pushPhase("post", forms.post, order[forms.post] ?? []);
  pushPhase("delayed", "D", order.D ?? []);
  return steps;
}

export function stepKey(phase: StudyPhase, caseId: string): string {
  return `${phase}|${caseId}`;
}

export function engineEventsFromRows(rows: readonly StoredEventRow[]): EngineEvent[] {
  return rows.map((r) => {
    const payload = JSON.parse(r.payload) as Record<string, unknown>;
    const ev: EngineEvent = {
      seq: r.seq,
      ts: r.ts,
      type: r.type,
      goalMet: r.goal_met === 1,
    };
    if (r.type === "move") {
      ev.move = {
        program: String(payload.program) as Program,
        passFrom: String(payload.passFrom),
        passTo: String(payload.passTo),
      };
    } else if (r.type === "move_rejected") {
      ev.move = {
        program: String(payload.program) as Program,
        passFrom: String(payload.passFrom),
        passTo: String(payload.passTo),
      };
      ev.reason = String(payload.reason ?? "");
    } else if (r.type === "hint_shown") {
      ev.hintId = String(payload.hint_id ?? "");
    }
    return ev;
  });
}

export interface DerivedStatus {
  status: SessionStatus;
  phase: StudyPhase | "complete";
  form_id: "" | StudyForm;
  case_id: string | null;
  step: StudyStep | null;
  reason?: "main_timeout" | "core_incomplete" | "delayed_missing";
  at?: number;
  availableAt?: number;
  mainDeadlineAt?: number;
  last_seq: number;
  accepted: Set<string>;
  currentStep: StudyStep | null;
  persistIncomplete?: { at: number; reason: "main_timeout" | "core_incomplete" };
  derivedPostDoneAt?: number;
  derivedDelayedDoneAt?: number;
}

export function deriveStatus(
  ctx: AppContext,
  session: StudySessionRow,
  responses: readonly ResponseRow[],
  lastSeq: number,
  now: number,
): DerivedStatus {
  const manifest = ctx.content.manifest;
  const steps = buildSteps(session, manifest);
  const accepted = new Set<string>(responses.map((r) => stepKey(r.phase, r.case_id)));
  const currentStep = steps.find((s) => !accepted.has(stepKey(s.phase, s.case_id))) ?? null;
  const delayedSteps = steps.filter((s) => s.phase === "delayed");
  const coreSteps = steps.filter((s) => s.phase !== "delayed");
  const coreComplete = coreSteps.every((s) => accepted.has(stepKey(s.phase, s.case_id)));
  const delayedComplete =
    delayedSteps.length > 0 &&
    delayedSteps.every((s) => accepted.has(stepKey(s.phase, s.case_id)));
  const mainStep = steps.find((s) => s.is_main) ?? null;
  const mainKey = mainStep ? stepKey(mainStep.phase, mainStep.case_id) : null;
  const acceptedMain = mainKey !== null && accepted.has(mainKey);
  const studyClose = manifest.study_close_at;

  const derivePostDoneAt = (): number | undefined => {
    if (session.post_done_at !== null) return session.post_done_at;
    const postTimes = responses
      .filter((r) => r.phase === "post")
      .map((r) => r.submitted_at);
    return postTimes.length ? Math.max(...postTimes) : undefined;
  };
  const deriveDelayedDoneAt = (): number | undefined => {
    if (session.delayed_done_at !== null) return session.delayed_done_at;
    const times = responses
      .filter((r) => r.phase === "delayed")
      .map((r) => r.submitted_at);
    return times.length ? Math.max(...times) : undefined;
  };

  const phaseOf = (step: StudyStep | null): StudyPhase | "complete" => (step ? step.phase : "complete");
  const formOf = (step: StudyStep | null): "" | StudyForm => (step ? step.form_id : "");

  // Persisted terminal incomplete wins.
  if (session.incomplete_at !== null && session.incomplete_reason !== null) {
    return {
      status: "incomplete",
      phase: phaseOf(currentStep),
      form_id: formOf(currentStep),
      case_id: null,
      step: null,
      reason: session.incomplete_reason,
      at: session.incomplete_at,
      last_seq: lastSeq,
      accepted,
      currentStep,
    };
  }

  const deadline = session.main_deadline_at;
  const mainTimedOut =
    !acceptedMain && deadline !== null && deadline <= studyClose && now >= deadline;

  if (mainTimedOut && deadline !== null) {
    return {
      status: "incomplete",
      phase: phaseOf(currentStep),
      form_id: formOf(currentStep),
      case_id: null,
      step: null,
      reason: "main_timeout",
      at: deadline,
      last_seq: lastSeq,
      accepted,
      currentStep,
      persistIncomplete: { at: deadline, reason: "main_timeout" },
    };
  }

  if (!coreComplete && now >= studyClose) {
    return {
      status: "incomplete",
      phase: phaseOf(currentStep),
      form_id: formOf(currentStep),
      case_id: null,
      step: null,
      reason: "core_incomplete",
      at: studyClose,
      last_seq: lastSeq,
      accepted,
      currentStep,
      persistIncomplete: { at: studyClose, reason: "core_incomplete" },
    };
  }

  if (coreComplete) {
    if (delayedComplete) {
      return {
        status: "complete",
        phase: "complete",
        form_id: "",
        case_id: null,
        step: null,
        last_seq: lastSeq,
        accepted,
        currentStep: null,
        derivedPostDoneAt: derivePostDoneAt(),
        derivedDelayedDoneAt: deriveDelayedDoneAt(),
      };
    }
    if (now >= studyClose) {
      return {
        status: "delayed_missing",
        phase: "delayed",
        form_id: "D",
        case_id: null,
        step: null,
        reason: "delayed_missing",
        at: studyClose,
        last_seq: lastSeq,
        accepted,
        currentStep,
        derivedPostDoneAt: derivePostDoneAt(),
      };
    }
    const postDoneAt = derivePostDoneAt();
    const availableAt = postDoneAt !== undefined ? postDoneAt + manifest.delayed_gate_ms : undefined;
    if (availableAt !== undefined && now < availableAt) {
      return {
        status: "waiting",
        phase: "delayed",
        form_id: "D",
        case_id: null,
        step: null,
        availableAt,
        last_seq: lastSeq,
        accepted,
        currentStep,
        derivedPostDoneAt: postDoneAt,
      };
    }
    const step = currentStep;
    return {
      status: "active",
      phase: "delayed",
      form_id: "D",
      case_id: step ? step.case_id : null,
      step,
      last_seq: lastSeq,
      accepted,
      currentStep: step,
      derivedPostDoneAt: postDoneAt,
    };
  }

  // Core active.
  const step = currentStep;
  const mainDeadlineAt =
    !acceptedMain && deadline !== null ? deadline : undefined;
  return {
    status: "active",
    phase: phaseOf(step),
    form_id: formOf(step),
    case_id: step ? step.case_id : null,
    step,
    last_seq: lastSeq,
    accepted,
    currentStep: step,
    mainDeadlineAt,
  };
}

export function nextInfoFromDerived(_session: StudySessionRow, derived: DerivedStatus): NextInfo {
  switch (derived.status) {
    case "active":
      return {
        status: "active",
        phase: derived.phase as StudyPhase,
        form_id: derived.form_id,
        case_id: derived.case_id,
        last_seq: derived.last_seq,
        available_at: null,
        main_deadline_at:
          derived.step?.is_main === true && derived.mainDeadlineAt !== undefined
            ? iso(derived.mainDeadlineAt)
            : null,
        terminal_reason: null,
        terminal_at: null,
      };
    case "waiting":
      return {
        status: "waiting",
        phase: "delayed",
        form_id: "D",
        case_id: null,
        last_seq: derived.last_seq,
        available_at: iso(derived.availableAt) ?? null,
        main_deadline_at: null,
        terminal_reason: null,
        terminal_at: null,
      };
    case "incomplete":
      return {
        status: "incomplete",
        phase: derived.phase === "complete" ? null : derived.phase,
        form_id: derived.form_id,
        case_id: null,
        last_seq: derived.last_seq,
        available_at: null,
        main_deadline_at: null,
        terminal_reason:
          derived.reason === "main_timeout" || derived.reason === "core_incomplete"
            ? derived.reason
            : null,
        terminal_at: iso(derived.at) ?? null,
      };
    case "delayed_missing":
      return {
        status: "delayed_missing",
        phase: "delayed",
        form_id: "D",
        case_id: null,
        last_seq: derived.last_seq,
        available_at: null,
        main_deadline_at: null,
        terminal_reason: null,
        terminal_at: iso(derived.at) ?? null,
      };
    case "complete":
      return {
        status: "complete",
        phase: null,
        form_id: null,
        case_id: null,
        last_seq: derived.last_seq,
        available_at: null,
        main_deadline_at: null,
        terminal_reason: null,
        terminal_at: null,
      };
  }
}

export function persistDerivedIncomplete(
  db: Db,
  sessionId: string,
  derived: DerivedStatus,
): void {
  if (derived.persistIncomplete) {
    db.prepare(
      `UPDATE sessions
       SET incomplete_at = ?, incomplete_reason = ?, post_done_at = NULL, delayed_done_at = NULL
       WHERE id = ? AND incomplete_at IS NULL`,
    ).run(derived.persistIncomplete.at, derived.persistIncomplete.reason, sessionId);
  }
}

export function computeNextInfo(
  ctx: AppContext,
  sessionId: string,
  now: number,
): { session: StudySessionRow; responses: ResponseRow[]; lastSeq: number; derived: DerivedStatus; next: NextInfo } {
  const session = getSessionRow(ctx.db, sessionId);
  if (!session) throw new HttpError(401, "session_not_found");
  const responses = getResponses(ctx.db, sessionId);
  const lastSeq = getLastSeq(ctx.db, sessionId);
  const derived = deriveStatus(ctx, session, responses, lastSeq, now);
  return { session, responses, lastSeq, derived, next: nextInfoFromDerived(session, derived) };
}

// ---------------------------------------------------------------------------
// Enrollment / assignment
// ---------------------------------------------------------------------------

const CONDITIONS: readonly Condition[] = ["editor", "worked_example"];
const FORM_ORDERS: readonly FormOrder[] = ["A_B", "B_A"];

function allocateSlot(
  ctx: AppContext,
  now: number,
): { block: number; slot: number; condition: Condition; form_order: FormOrder } {
  const db = ctx.db;
  // Find an unused slot inside an existing block first.
  const free = db
    .prepare(
      `SELECT ab.block AS block, ab.slot AS slot, ab.condition AS condition, ab.form_order AS form_order
       FROM assignment_blocks ab
       LEFT JOIN sessions s ON s.block = ab.block AND s.slot = ab.slot
       WHERE s.id IS NULL
       ORDER BY ab.block ASC, ab.slot ASC
       LIMIT 1`,
    )
    .get() as unknown as
    | { block: number; slot: number; condition: Condition; form_order: FormOrder }
    | undefined;
  if (free) return free;

  const maxRow = db
    .prepare(`SELECT COALESCE(MAX(block), -1) AS max_block FROM assignment_blocks`)
    .get() as unknown as { max_block: number };
  const block = Number(maxRow.max_block) + 1;
  const combos: { condition: Condition; form_order: FormOrder }[] = [];
  for (const condition of CONDITIONS) {
    for (const form_order of FORM_ORDERS) combos.push({ condition, form_order });
  }
  const permuted = shuffleWith(combos, ctx.rng);
  const insert = db.prepare(
    `INSERT INTO assignment_blocks (block, slot, condition, form_order) VALUES (?, ?, ?, ?)`,
  );
  permuted.forEach((combo, i) => {
    insert.run(block, i + 1, combo.condition, combo.form_order);
  });
  void now;
  const first = permuted[0]!;
  return { block, slot: 1, condition: first.condition, form_order: first.form_order };
}

export function generateOptionsForSession(
  ctx: AppContext,
  sessionId: string,
  caseIds: readonly string[],
): void {
  const insert = ctx.db.prepare(
    `INSERT INTO options (session_id, case_id, field, display_position, token, canonical_index)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  for (const caseId of caseIds) {
    const kase = ctx.content.cases.get(caseId);
    if (!kase) throw new HttpError(500, "content_missing_case");
    const rendered = ctx.engine.renderOptions(kase);
    for (const field of ["headline", "limitation"] as const) {
      const texts = field === "headline" ? rendered.headlineOptions : rendered.evidenceOptions;
      const positions = shuffleWith([0, 1, 2, 3], ctx.rng);
      const used = new Set<string>();
      positions.forEach((canonicalIndex, displayPosition) => {
        let token = randomToken(9);
        let guard = 0;
        while (used.has(token) && guard < 20) {
          token = randomToken(9);
          guard += 1;
        }
        used.add(token);
        insert.run(sessionId, caseId, field, displayPosition, token, canonicalIndex);
      });
      void texts;
    }
  }
}

export interface EnrollInput {
  participant_code?: string;
  consent_version: string;
  consent_accepted: boolean;
}

export interface EnrollResult {
  session_id: string;
  condition: Condition;
  form_order: FormOrder;
  /** Returned once when STUDY_OPEN issues a random anonymous code. */
  participant_code?: string;
}

export function enrollOrResume(ctx: AppContext, input: EnrollInput): EnrollResult {
  const manifest = ctx.content.manifest;
  if (input.consent_accepted !== true) {
    throw new HttpError(403, "consent_required");
  }
  if (input.consent_version !== manifest.consent_version) {
    throw new HttpError(400, "invalid_consent_version");
  }
  const rawCode = (input.participant_code ?? "").trim();
  const isNewAnonymous = rawCode.length === 0;
  if (isNewAnonymous && !ctx.config.studyOpen) {
    throw new HttpError(400, "invalid_request", { field: "participant_code" });
  }
  const issuedCode = isNewAnonymous ? `anon-${randomToken(18)}` : undefined;
  const effectiveCode = issuedCode ?? rawCode;
  const codeHash = sha256Hex(effectiveCode);
  const inAllowlist = !isNewAnonymous && ctx.inviteHashes.has(codeHash);

  const db = ctx.db;
  return writeTx(ctx, () => {
    const now = ctx.now();
    const existing = db
      .prepare(
        `SELECT s.*, ab.condition AS condition, ab.form_order AS form_order
         FROM sessions s
         JOIN assignment_blocks ab ON ab.block = s.block AND ab.slot = s.slot
         WHERE s.participant_code_hash = ?`,
      )
      .get(codeHash) as unknown as StudySessionRow | undefined;
    if (existing) {
      if (!inAllowlist && !ctx.config.studyOpen) {
        throw new HttpError(401, "invalid_code");
      }
      // Resume: persist derived terminal transitions, never re-randomise.
      const responses = getResponses(db, existing.id);
      const lastSeq = getLastSeq(db, existing.id);
      const derived = deriveStatus(ctx, existing, responses, lastSeq, now);
      persistDerivedIncomplete(db, existing.id, derived);
      return {
        session_id: existing.id,
        condition: existing.condition,
        form_order: existing.form_order,
      };
    }

    if (!isNewAnonymous && !inAllowlist) {
      throw new HttpError(401, "invalid_code");
    }

    const assigned = allocateSlot(ctx, now);
    const sessionId = randomId(24);
    const testOrder = {
      A: shuffleWith(manifest.forms.A, ctx.rng),
      B: shuffleWith(manifest.forms.B, ctx.rng),
      D: shuffleWith(manifest.forms.D, ctx.rng),
    };
    db.prepare(
      `INSERT INTO sessions (
         id, participant_code_hash, consent_version, consent_at, content_version,
         protocol_version, block, slot, test_order_json, created_at,
         main_deadline_at, incomplete_at, incomplete_reason, post_done_at, delayed_done_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, NULL)`,
    ).run(
      sessionId,
      codeHash,
      manifest.consent_version,
      now,
      manifest.content_version,
      manifest.protocol_version,
      assigned.block,
      assigned.slot,
      JSON.stringify(testOrder),
      now,
    );

    // Per-session, per-case independent option permutations for every case the
    // session could encounter.
    generateOptionsForSession(ctx, sessionId, [...ctx.content.cases.keys()]);

    return {
      session_id: sessionId,
      condition: assigned.condition,
      form_order: assigned.form_order,
      ...(issuedCode ? { participant_code: issuedCode } : {}),
    };
  });
}

// ---------------------------------------------------------------------------
// Option mapping
// ---------------------------------------------------------------------------

export interface PublicOptions {
  headline: { token: string; text: string }[];
  limitation: { token: string; text: string }[];
}

export function getPublicOptions(ctx: AppContext, sessionId: string, caseId: string): PublicOptions {
  const kase = ctx.content.cases.get(caseId);
  if (!kase) throw new HttpError(500, "content_missing_case");
  const rendered = ctx.engine.renderOptions(kase);
  const rows = ctx.db
    .prepare(
      `SELECT field, display_position, token, canonical_index
       FROM options WHERE session_id = ? AND case_id = ?
       ORDER BY field ASC, display_position ASC`,
    )
    .all(sessionId, caseId) as unknown as {
    field: "headline" | "limitation";
    display_position: number;
    token: string;
    canonical_index: number;
  }[];
  const headline: { token: string; text: string }[] = [];
  const limitation: { token: string; text: string }[] = [];
  for (const row of rows) {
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

export interface TranslatedOption {
  canonicalIndex: number;
  displayPosition: number;
}

export function lookupOptionToken(
  ctx: AppContext,
  sessionId: string,
  caseId: string,
  field: "headline" | "limitation",
  token: string,
): TranslatedOption | null {
  const row = ctx.db
    .prepare(
      `SELECT canonical_index, display_position FROM options
       WHERE session_id = ? AND case_id = ? AND field = ? AND token = ?`,
    )
    .get(sessionId, caseId, field, token) as unknown as
    | { canonical_index: number; display_position: number }
    | undefined;
  if (!row) return null;
  return { canonicalIndex: Number(row.canonical_index), displayPosition: Number(row.display_position) };
}

// ---------------------------------------------------------------------------
// Current case view
// ---------------------------------------------------------------------------

export interface WorkedExamplePayload {
  controlEnd: Cells;
}

export type CaseViewModel = WirePublicCaseView;

export function getCurrentCaseView(
  ctx: AppContext,
  sessionId: string,
  caseId: string,
  now: number,
): CaseViewModel {
  if (!ctx.content.cases.has(caseId)) throw new HttpError(404, "unknown_case");
  const session = getSessionRow(ctx.db, sessionId);
  if (!session) throw new HttpError(401, "session_not_found");
  const responses = getResponses(ctx.db, sessionId);
  const lastSeq = getLastSeq(ctx.db, sessionId);
  const derived = deriveStatus(ctx, session, responses, lastSeq, now);

  if (derived.status !== "active") {
    if (derived.status === "incomplete") {
      throw new HttpError(409, "session_incomplete", {
        reason: derived.reason,
        at: iso(derived.at),
      });
    }
    if (derived.status === "waiting") {
      throw new HttpError(409, "delayed_locked", { available_at: iso(derived.availableAt) });
    }
    if (derived.status === "delayed_missing") {
      throw new HttpError(409, "delayed_missing", { at: iso(derived.at) });
    }
    throw new HttpError(409, "session_complete");
  }
  const step = derived.step;
  if (!step || step.case_id !== caseId) {
    throw new HttpError(403, "case_not_current");
  }
  const kase = ctx.content.cases.get(caseId) as Case;
  const rows = getEventsForCase(ctx.db, sessionId, step.phase, caseId);
  if (step.is_main && !rows.some((r) => r.type === "case_open")) {
    throw new HttpError(409, "case_open_required");
  }
  const replay = ctx.engine.replay(kase, session.condition, engineEventsFromRows(rows));
  const breakdownOpened = rows.some((r) => r.type === "breakdown_open");
  const hideTestGroupRows = kase.kind === "test" && !breakdownOpened;
  const table = hideTestGroupRows ? overallOnlyCells(replay.state.cells) : replay.state.cells;
  const options = getPublicOptions(ctx, sessionId, caseId);
  const controlEnd =
    session.condition === "worked_example" &&
    step.phase === "practice" &&
    step.is_main &&
    kase.kind === "build" &&
    kase.controlEnd
      ? kase.controlEnd
      : null;
  return buildPublicCaseView({
    kase,
    table,
    controlEnd,
    headlineOptions: options.headline.map((o) => ({ token: o.token, label: o.text })),
    evidenceOptions: options.limitation.map((o) => ({ token: o.token, label: o.text })),
    lastSeq,
    interactive:
      kase.kind === "build" &&
      session.condition === "editor" &&
      step.phase === "practice" &&
      step.is_main,
    hintsEnabled: false,
  });
}

// ---------------------------------------------------------------------------
// Transaction wrapper (kept here so every study write shares it)
// ---------------------------------------------------------------------------

export function writeTx<T>(ctx: AppContext, fn: () => T): T {
  const db = ctx.db;
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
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
        // ignore
      }
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Receipts
// ---------------------------------------------------------------------------

export interface StoredReceipt {
  digest: string;
  receipt: Record<string, unknown>;
}

export function lookupReceipt(
  ctx: AppContext,
  sessionId: string,
  requestId: string,
): StoredReceipt | null {
  const row = ctx.db
    .prepare(`SELECT digest, receipt_json FROM receipts WHERE session_id = ? AND request_id = ?`)
    .get(sessionId, requestId) as unknown as { digest: string; receipt_json: string } | undefined;
  if (!row) return null;
  return {
    digest: row.digest,
    receipt: JSON.parse(row.receipt_json) as Record<string, unknown>,
  };
}

export function storeReceipt(
  ctx: AppContext,
  sessionId: string,
  requestId: string,
  digest: string,
  receipt: Record<string, unknown>,
  createdAt: number,
): void {
  ctx.db
    .prepare(
      `INSERT INTO receipts (session_id, request_id, digest, receipt_json, created_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(sessionId, requestId, digest, JSON.stringify(receipt), createdAt);
}

export function receiptOrConflict(
  ctx: AppContext,
  sessionId: string,
  requestId: string,
  digest: string,
): Record<string, unknown> | null {
  const existing = lookupReceipt(ctx, sessionId, requestId);
  if (!existing) return null;
  if (existing.digest !== digest) {
    throw new HttpError(409, "request_id_conflict");
  }
  return existing.receipt;
}

// ---------------------------------------------------------------------------
// Event writes
// ---------------------------------------------------------------------------

type AppendResult =
  | { seq: number; type: StoredEventType; applied: boolean; reason?: string }
  | { seq: number; type: "move_rejected"; applied: false; reason: string };

function appendEvent(
  ctx: AppContext,
  sessionId: string,
  seq: number,
  phase: StudyPhase,
  caseId: string,
  ts: number,
  type: StoredEventType,
  payload: Record<string, unknown>,
  requestId: string,
  goalMet = false,
): void {
  ctx.db
    .prepare(
      `INSERT INTO events (session_id, seq, phase, case_id, ts, type, payload, request_id, goal_met)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(sessionId, seq, phase, caseId, ts, type, JSON.stringify(payload), requestId, goalMet ? 1 : 0);
}

function terminalConflict(derived: DerivedStatus): HttpError {
  switch (derived.status) {
    case "incomplete":
      return new HttpError(409, "session_incomplete", {
        reason: derived.reason,
        at: iso(derived.at),
        incomplete_at: iso(derived.at),
      });
    case "waiting":
      return new HttpError(409, "delayed_locked", { available_at: iso(derived.availableAt) });
    case "delayed_missing":
      return new HttpError(409, "delayed_missing", { at: iso(derived.at) });
    case "complete":
      return new HttpError(409, "session_complete");
    default:
      return new HttpError(409, "session_not_active");
  }
}

export interface EventsReceipt {
  last_seq: number;
  state: State;
  results: { seq: number; type: string; applied: boolean; reason?: string }[];
  main_deadline_at?: string;
}

export function processEvents(
  ctx: AppContext,
  sessionId: string,
  req: EventsRequest,
): Record<string, unknown> {
  const actions = req.actions as ParsedAction[];
  const digest = requestDigest({
    kind: "events",
    phase: req.phase,
    case_id: req.case_id,
    expected_seq: req.expected_seq,
    actions,
  });

  return writeTx(ctx, () => {
    // Exact retry lookup happens before phase/sequence/timeout checks.
    const retried = receiptOrConflict(ctx, sessionId, req.request_id, digest);
    if (retried) return retried;

    const now = ctx.now();
    const session = getSessionRow(ctx.db, sessionId);
    if (!session) throw new HttpError(401, "session_not_found");
    let responses = getResponses(ctx.db, sessionId);
    let lastSeq = getLastSeq(ctx.db, sessionId);
    const derived = deriveStatus(ctx, session, responses, lastSeq, now);

    if (derived.status === "incomplete") {
      if (derived.persistIncomplete) persistDerivedIncomplete(ctx.db, sessionId, derived);
      const err = terminalConflict(derived);
      if (derived.persistIncomplete) {
        err.commitOnError = true;
        err.details = { ...(err.details ?? {}), persisted: true };
      }
      throw err;
    }

    // N2: After a reload, refuse re-filing an already-accepted response with a new
    // request_id and return the current next step so the UI can resync cleanly.
    const alreadyAccepted = responses.some(
      (r) => r.phase === req.phase && r.case_id === req.case_id,
    );
    if (alreadyAccepted) {
      throw new HttpError(409, "already_accepted", {
        next: nextInfoFromDerived(session, derived),
        last_seq: lastSeq,
      });
    }

    if (derived.status !== "active") throw terminalConflict(derived);

    const step = derived.step;
    if (!step) throw new HttpError(409, "session_not_active");
    if (step.phase !== req.phase) {
      throw new HttpError(409, "wrong_phase", {
        current_phase: step.phase,
        next: nextInfoFromDerived(session, derived),
      });
    }
    if (step.case_id !== req.case_id) {
      throw new HttpError(409, "wrong_case", {
        current_case_id: step.case_id,
        next: nextInfoFromDerived(session, derived),
      });
    }
    if (req.expected_seq !== lastSeq) {
      throw new HttpError(409, "stale_sequence", { last_seq: lastSeq });
    }
    if (actions.length === 0) throw new HttpError(400, "empty_actions");

    const kase = ctx.content.cases.get(step.case_id);
    if (!kase) throw new HttpError(500, "content_missing_case");

    const existingRows = getEventsForCase(ctx.db, sessionId, step.phase, step.case_id);
    const engineEvents = engineEventsFromRows(existingRows);
    const replay = ctx.engine.replay(kase, session.condition, engineEvents);
    let state: State = replay.state;
    const undoStack: State[] = [...replay.undo];
    const redoStack: State[] = [...replay.redo];
    let opened = existingRows.some((r) => r.type === "case_open");
    let breakdownOpened = existingRows.some((r) => r.type === "breakdown_open");
    let goalRecorded = existingRows.some((r) => r.goal_met === 1);

    const isEditorMainBuild =
      kase.kind === "build" &&
      step.phase === "practice" &&
      step.is_main &&
      session.condition === "editor";
    const isFixed = kase.kind !== "build";

    let seq = lastSeq;
    const results: EventsReceipt["results"] = [];
    let deadlineSetHere: number | null = null;

    const checkAndFlagGoal = (): boolean => {
      if (!isEditorMainBuild || goalRecorded) return false;
      if (kase.kind !== "build") return false;
      const met = ctx.engine.checkGoal(state, kase.goal).met;
      if (met) {
        goalRecorded = true;
        return true;
      }
      return false;
    };

    for (const action of actions) {
      if (action.type === "case_open") {
        if (opened) {
          results.push({ seq, type: "case_open", applied: false });
          continue;
        }
        // Require case_open first when the case has no log yet.
        opened = true;
        seq += 1;
        appendEvent(ctx, sessionId, seq, step.phase, step.case_id, now, "case_open", {}, req.request_id);
        results.push({ seq, type: "case_open", applied: true });
        if (step.is_main) {
          const deadline = now + ctx.content.manifest.main_budget_ms;
          ctx.db
            .prepare(
              `UPDATE sessions SET main_deadline_at = ? WHERE id = ? AND main_deadline_at IS NULL`,
            )
            .run(deadline, sessionId);
          deadlineSetHere = deadline;
          session.main_deadline_at = deadline;
        }
        continue;
      }

      if (!opened) throw new HttpError(409, "case_open_required");

      if (action.type === "move") {
        if (!isEditorMainBuild) throw new HttpError(409, "action_not_permitted");
        const move: Move = { program: action.program, passFrom: action.passFrom, passTo: action.passTo };
        const res = ctx.engine.applyMove(state, move);
        seq += 1;
        if (res.ok) {
          const prev = structuredClone(state);
          state = res.state;
          undoStack.push(prev);
          redoStack.length = 0;
          const goalMet = checkAndFlagGoal();
          appendEvent(
            ctx,
            sessionId,
            seq,
            step.phase,
            step.case_id,
            now,
            "move",
            { program: move.program, passFrom: move.passFrom, passTo: move.passTo },
            req.request_id,
            goalMet,
          );
          results.push({ seq, type: "move", applied: true });
        } else {
          appendEvent(
            ctx,
            sessionId,
            seq,
            step.phase,
            step.case_id,
            now,
            "move_rejected",
            { program: move.program, passFrom: move.passFrom, passTo: move.passTo, reason: res.reason },
            req.request_id,
          );
          results.push({ seq, type: "move_rejected", applied: false, reason: res.reason });
        }
        continue;
      }

      if (action.type === "undo" || action.type === "redo" || action.type === "reset") {
        if (!isEditorMainBuild) throw new HttpError(409, "action_not_permitted");
        if (action.type === "undo") {
          const prev = undoStack.pop();
          if (!prev) throw new HttpError(409, "undo_unavailable");
          redoStack.push(structuredClone(state));
          state = prev;
        } else if (action.type === "redo") {
          const next = redoStack.pop();
          if (!next) throw new HttpError(409, "redo_unavailable");
          undoStack.push(structuredClone(state));
          state = next;
        } else {
          state = ctx.engine.initialState(kase);
          undoStack.length = 0;
          redoStack.length = 0;
        }
        seq += 1;
        const goalMet = checkAndFlagGoal();
        appendEvent(ctx, sessionId, seq, step.phase, step.case_id, now, action.type, {}, req.request_id, goalMet);
        results.push({ seq, type: action.type, applied: true });
        continue;
      }

      if (action.type === "breakdown_open") {
        if (!isFixed) throw new HttpError(409, "action_not_permitted");
        if (breakdownOpened) {
          results.push({ seq, type: "breakdown_open", applied: false });
          continue;
        }
        breakdownOpened = true;
        seq += 1;
        appendEvent(ctx, sessionId, seq, step.phase, step.case_id, now, "breakdown_open", {}, req.request_id);
        results.push({ seq, type: "breakdown_open", applied: true });
        continue;
      }

      if (action.type === "hint_request") {
        // Hints are disabled in both study arms and absent from the pilot.
        throw new HttpError(409, "hints_disabled");
      }

      throw new HttpError(400, "invalid_action");
    }

    const hideTestGroupRows = kase.kind === "test" && !breakdownOpened;
    const deadlineMs = step.is_main ? (deadlineSetHere ?? session.main_deadline_at) : null;
    const receipt: WireEventResult = {
      last_seq: seq,
      state: hideTestGroupRows ? overallOnlyCells(state.cells) : state.cells,
      rejected: results
        .filter((r) => r.type === "move_rejected" && r.reason)
        .map((r) => ({ reason: r.reason! })),
      hint: null,
      main_deadline_at: deadlineMs !== null ? (iso(deadlineMs) ?? null) : null,
    };
    storeReceipt(ctx, sessionId, req.request_id, digest, receipt as unknown as Record<string, unknown>, now);
    void responses;
    return receipt as unknown as Record<string, unknown>;
  });
}

// ---------------------------------------------------------------------------
// Response writes
// ---------------------------------------------------------------------------

interface NormalizedCommit {
  comparison: "overall" | "by_level";
  numbers: [string, string];
  headline: number;
  limitation: number;
}

function normalizeAndValidateRefs(
  kase: Case,
  numbers: readonly [string, string],
): [string, string] {
  if (numbers[0] === numbers[1]) throw new HttpError(400, "invalid_numbers");
  const levelIds = new Set(kase.levels.map((l) => l.id));
  const parsed: { program: Program; row: string; ref: string }[] = [];
  for (const ref of numbers) {
    const match = /^([AB])\.([^.]+)$/.exec(ref);
    if (!match) throw new HttpError(400, "invalid_reference");
    const program = match[1] as Program;
    const row = match[2] as string;
    if (row !== "overall" && !levelIds.has(row)) {
      throw new HttpError(400, "invalid_reference");
    }
    parsed.push({ program, row, ref });
  }
  const a = parsed.find((p) => p.program === "A");
  const b = parsed.find((p) => p.program === "B");
  if (!a || !b || a.row !== b.row) {
    throw new HttpError(400, "invalid_numbers");
  }
  return [a.ref, b.ref];
}

function feedbackForPractice(
  ctx: AppContext,
  kase: Case,
  canonical: NormalizedCommit,
  score: { comparison: 0 | 1; numbers: 0 | 1; headline: 0 | 1; limitation: 0 | 1; total: number },
  gradedState: State,
): Record<string, unknown> {
  const feedback: Record<string, unknown> = {
    items: {
      comparison: score.comparison,
      numbers: score.numbers,
      headline: score.headline,
      limitation: score.limitation,
    },
    total: score.total,
    answer_key: {
      comparison: kase.answerKey.comparison,
      numbers: [...kase.answerKey.numbers],
      headline: kase.answerKey.headline,
      limitation: kase.answerKey.limitation,
    },
    explanation: caseExplanation(kase),
  };
  if (kase.kind === "build") {
    feedback.original_state = ctx.engine.initialState(kase);
    feedback.submitted_state = gradedState;
    feedback.goal_met = true;
  }
  return feedback;
}

export function processResponse(
  ctx: AppContext,
  sessionId: string,
  req: ResponseRequest,
): Record<string, unknown> {
  const digest = requestDigest({
    kind: "response",
    phase: req.phase,
    case_id: req.case_id,
    expected_seq: req.expected_seq,
    commit: req.commit,
  });

  return writeTx(ctx, () => {
    const retried = receiptOrConflict(ctx, sessionId, req.request_id, digest);
    if (retried) return retried;

    const now = ctx.now();
    const session = getSessionRow(ctx.db, sessionId);
    if (!session) throw new HttpError(401, "session_not_found");
    const responses = getResponses(ctx.db, sessionId);
    const lastSeq = getLastSeq(ctx.db, sessionId);
    const derived = deriveStatus(ctx, session, responses, lastSeq, now);

    if (derived.status === "incomplete") {
      if (derived.persistIncomplete) persistDerivedIncomplete(ctx.db, sessionId, derived);
      const err = terminalConflict(derived);
      if (derived.persistIncomplete) {
        err.commitOnError = true;
        err.details = { ...(err.details ?? {}), persisted: true };
      }
      throw err;
    }

    // N2: After a reload, refuse re-filing an already-accepted response with a new
    // request_id and return the current next step so the UI can resync cleanly.
    const alreadyAccepted = responses.some(
      (r) => r.phase === req.phase && r.case_id === req.case_id,
    );
    if (alreadyAccepted) {
      throw new HttpError(409, "already_accepted", {
        next: nextInfoFromDerived(session, derived),
        last_seq: lastSeq,
      });
    }

    if (derived.status !== "active") throw terminalConflict(derived);

    const step = derived.step;
    if (!step) throw new HttpError(409, "session_not_active");
    if (step.phase !== req.phase) {
      throw new HttpError(409, "wrong_phase", {
        current_phase: step.phase,
        next: nextInfoFromDerived(session, derived),
      });
    }
    if (step.case_id !== req.case_id) {
      throw new HttpError(409, "wrong_case", {
        current_case_id: step.case_id,
        next: nextInfoFromDerived(session, derived),
      });
    }
    if (req.expected_seq !== lastSeq) {
      throw new HttpError(409, "stale_sequence", { last_seq: lastSeq });
    }

    const kase = ctx.content.cases.get(step.case_id);
    if (!kase) throw new HttpError(500, "content_missing_case");

    const rows = getEventsForCase(ctx.db, sessionId, step.phase, step.case_id);
    if (!rows.some((r) => r.type === "case_open")) {
      throw new HttpError(409, "case_open_required");
    }

    // Translate opaque tokens to canonical indices (foreign/unknown tokens are
    // rejected before any grading).
    const headlineOpt = lookupOptionToken(ctx, sessionId, step.case_id, "headline", req.commit.headline);
    const limitationOpt = lookupOptionToken(
      ctx,
      sessionId,
      step.case_id,
      "limitation",
      req.commit.limitation,
    );
    if (!headlineOpt) throw new HttpError(400, "invalid_option_token", { field: "headline" });
    if (!limitationOpt) throw new HttpError(400, "invalid_option_token", { field: "limitation" });

    const normalizedNumbers = normalizeAndValidateRefs(kase, req.commit.numbers);
    const canonical: NormalizedCommit = {
      comparison: req.commit.comparison,
      numbers: normalizedNumbers,
      headline: headlineOpt.canonicalIndex,
      limitation: limitationOpt.canonicalIndex,
    };

    const replay = ctx.engine.replay(kase, session.condition, engineEventsFromRows(rows));
    const gradedState = replay.state;

    if (kase.kind === "build") {
      const goal = ctx.engine.checkGoal(gradedState, kase.goal);
      if (!goal.met) {
        // Neutral retry: append attempt_rejected, keep the case active, never
        // reveal a score, solution or goal result.
        const seq = lastSeq + 1;
        const payload =
          session.condition === "worked_example" ? { condition: "worked_example" } : {};
        appendEvent(
          ctx,
          sessionId,
          seq,
          step.phase,
          step.case_id,
          now,
          "attempt_rejected",
          payload,
          req.request_id,
        );
        const receipt: WireResponseResult = {
          last_seq: seq,
          outcome: "retry",
          message: "This table is not ready to file. Change the desk and submit again.",
          correction: null,
          corrections: null,
          stars: null,
          next_case_id: null,
        };
        storeReceipt(ctx, sessionId, req.request_id, digest, receipt as unknown as Record<string, unknown>, now);
        return receipt as unknown as Record<string, unknown>;
      }
    }

    const score = ctx.engine.scoreCommit(canonical as Commit, kase.answerKey);
    const seq = lastSeq + 1;
    appendEvent(
      ctx,
      sessionId,
      seq,
      step.phase,
      step.case_id,
      now,
      "commit_submit",
      {
        comparison: canonical.comparison,
        numbers: canonical.numbers,
        headline: canonical.headline,
        limitation: canonical.limitation,
      },
      req.request_id,
    );

    const openedBreakdown = rows.some((r) => r.type === "breakdown_open" && r.seq < seq) ? 1 : 0;
    const itemScores = {
      comparison: score.comparison,
      numbers: score.numbers,
      headline: score.headline,
      limitation: score.limitation,
    };
    ctx.db
      .prepare(
        `INSERT INTO responses (
           session_id, phase, case_id, submit_seq, commit_json, item_scores, total,
           opened_breakdown, submitted_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        sessionId,
        step.phase,
        step.case_id,
        seq,
        JSON.stringify(canonical),
        JSON.stringify(itemScores),
        score.total,
        openedBreakdown,
        now,
      );

    // Advance: record completion timestamps in the same transaction.
    const allResponses = getResponses(ctx.db, sessionId);
    const postDone = allResponses.filter((r) => r.phase === "post").length;
    const delayedDone = allResponses.filter((r) => r.phase === "delayed").length;
    const preDone = allResponses.filter((r) => r.phase === "pre").length;
    void preDone;
    if (step.phase === "post" && postDone === 3 && session.post_done_at === null) {
      ctx.db.prepare(`UPDATE sessions SET post_done_at = ? WHERE id = ?`).run(now, sessionId);
      session.post_done_at = now;
    }
    if (step.phase === "delayed" && delayedDone === 3 && session.delayed_done_at === null) {
      ctx.db.prepare(`UPDATE sessions SET delayed_done_at = ? WHERE id = ?`).run(now, sessionId);
      session.delayed_done_at = now;
    }

    // Derive the next state after advancement.
    const deriveAfter = deriveStatus(ctx, session, allResponses, seq, now);
    const next = nextInfoFromDerived(session, deriveAfter);
    const showCorrection = step.phase === "practice" && step.is_main;
    const originalCells = kase.kind === "build" ? kase.start : kase.table;
    const correction = showCorrection
      ? makeWireCorrection(ctx, kase, originalCells, gradedState.cells)
      : null;
    const message =
      step.phase === "practice"
        ? step.is_main
          ? "Filed. The correction is ready."
          : caseExplanation(kase) ?? "Filed."
        : "Filed. This test does not show a score or a solution.";
    const receipt: WireResponseResult = {
      last_seq: seq,
      outcome: "accepted",
      message,
      correction,
      corrections: null,
      stars: null,
      next_case_id: next.status === "active" && next.phase !== "delayed" ? next.case_id : null,
    };
    storeReceipt(ctx, sessionId, req.request_id, digest, receipt as unknown as Record<string, unknown>, now);
    return receipt as unknown as Record<string, unknown>;
  });
}

export function buildPublicDownloadUrl(): string {
  return "/";
}

export function parseStudyInstant(value: string | number): number {
  return parseInstant(value, "instant");
}

export function isBuildCase(kase: Case): kase is BuildCase {
  return kase.kind === "build";
}

/** Used by game/export to derive a case's condition-independent default state. */
export function defaultState(ctx: AppContext, kase: Case): State {
  return ctx.engine.initialState(kase);
}
