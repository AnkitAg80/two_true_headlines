import { headlineLabel, LIMITATIONS } from "../options";
import { hashString, seededOrder } from "../seed";
import {
  cloneCells,
  historyFrom,
  historyMove,
  historyRedo,
  historyReset,
  historyUndo,
  type DeskHistory,
} from "../table";
import type {
  Action,
  ApiClient,
  Cells,
  CommitBody,
  Condition,
  Correction,
  EventResult,
  FormId,
  FormOrder,
  GameSessionResult,
  MapView,
  NextView,
  Phase,
  ProgramId,
  PublicCaseView,
  ResponseResult,
  Stars,
  StudySessionResult,
} from "../types";
import { ApiError } from "../types";
import { isPuzzleUnlocked, PUZZLES, puzzleById, type PuzzleDef } from "../unlock";
import { CONTENT_VERSION } from "../version";
import {
  FORM_CASES,
  getPrivateCase,
  HINTS,
  isPrivateExplanation,
  MOCK_INVITES,
  PRACTICE_CASES,
  type AnswerKey,
  type PrivateCase,
} from "./catalog";
import { goalMet, scoreCommit, trueHeadlines } from "./grade";

const FORTY_EIGHT_H = 48 * 60 * 60 * 1000;
const MAIN_BUDGET_MS = 600_000;
const DEFAULT_CLOSE = Date.parse("2026-12-27T23:59:59.000Z");

type Stored = { digest: string; status: number; body: unknown };

type Runtime = {
  caseId: string;
  history: DeskHistory;
  openedBreakdown: boolean;
  hintsShown: number;
  movesToGoal: number | null;
  moveCount: number;
  opened: boolean;
};

type Step = { phase: Phase; formId: FormId; caseId: string };

type TokenRow = { token: string; index: 0 | 1 | 2 | 3 };
type TokenPack = { headline: TokenRow[]; evidence: TokenRow[] };

type Study = {
  id: string;
  token: string;
  code: string;
  condition: Condition;
  formOrder: FormOrder;
  orders: { A: string[]; B: string[]; D: string[] };
  tokens: Map<string, TokenPack>;
  lastSeq: number;
  receipts: Map<string, Stored>;
  cursor: number;
  runtime: Runtime | null;
  mainDeadline: number | null;
  mainAccepted: boolean;
  incomplete: { reason: "main_timeout" | "core_incomplete"; at: string } | null;
  postDoneAt: number | null;
  delayedDoneAt: number | null;
};

type GameMode = "coded" | "demo" | "judge_demo";

type GameStory = {
  caseId: string;
  runtime: Runtime;
  total: number | null;
  accepted: boolean;
};

type Run = {
  id: string;
  playerId: string;
  puzzleId: string;
  stories: GameStory[];
  index: number;
  lastSeq: number;
  receipts: Map<string, Stored>;
  held: Correction[];
  done: boolean;
};

type Player = {
  id: string;
  token: string;
  mode: GameMode;
  code: string | null;
  progress: Map<string, Stars>;
  runs: Run[];
  createReceipts: Map<string, Stored>;
};

type Packet = { status: number; body: unknown; setCookie?: { name: string; value: string } };

export type MockWorld = {
  client: ApiClient;
  request(method: string, path: string, body: unknown, cookie: string | null): Packet;
  setNow(ms: number): void;
  advance(ms: number): void;
  now(): number;
  studyCount(): number;
  codedStars(playerId: string): Record<string, Stars> | null;
};

export type MockOptions = {
  startMs?: number;
  invites?: readonly string[];
  studyCloseAt?: number;
};

const ASSIGNMENTS: { condition: Condition; formOrder: FormOrder }[] = [
  { condition: "editor", formOrder: "A_B" },
  { condition: "editor", formOrder: "B_A" },
  { condition: "worked_example", formOrder: "A_B" },
  { condition: "worked_example", formOrder: "B_A" },
];

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((item) => stable(item)).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stable(item)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function asIndex(value: number): 0 | 1 | 2 | 3 {
  if (value === 0 || value === 1 || value === 2 || value === 3) return value;
  throw new Error("index out of range");
}

function packet(status: number, body: unknown, setCookie?: Packet["setCookie"]): Packet {
  return setCookie ? { status, body, setCookie } : { status, body };
}

function fail(status: number, code: string, message: string): Packet {
  return { status, body: { error: code, message } };
}

function readCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const bits = part.trim().split("=");
    const key = bits[0];
    const value = bits.slice(1).join("=");
    if (key === name && value) return value;
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function hasOnly(obj: Record<string, unknown>, required: readonly string[], optional: readonly string[] = []): boolean {
  const keys = Object.keys(obj);
  for (const key of required) if (!(key in obj)) return false;
  for (const key of keys) {
    if (!required.includes(key) && !optional.includes(key)) return false;
  }
  return true;
}

function freshRuntime(spec: PrivateCase): Runtime {
  return {
    caseId: spec.id,
    history: historyFrom(spec.start),
    openedBreakdown: false,
    hintsShown: 0,
    movesToGoal: null,
    moveCount: 0,
    opened: false,
  };
}

function noteGoal(spec: PrivateCase, runtime: Runtime): void {
  if (spec.kind === "build" && runtime.movesToGoal === null && goalMet(spec, runtime.history.current)) {
    runtime.movesToGoal = runtime.moveCount;
  }
}

function makeTokens(seed: string): TokenPack {
  const pack = (field: string): TokenRow[] => {
    const order = seededOrder([0, 1, 2, 3], `${seed}:${field}`);
    return order.map((index, position) => ({
      index: asIndex(index),
      token: `op${hashString(`${seed}:${field}:${position}:${index}`).toString(16)}`,
    }));
  };
  return { headline: pack("h"), evidence: pack("e") };
}

function limitationAt(index: 0 | 1 | 2 | 3): string {
  return LIMITATIONS[index];
}

function projectCase(
  spec: PrivateCase,
  tokens: TokenPack,
  table: Cells,
  lastSeq: number,
  interactive: boolean,
  hintsEnabled: boolean,
  control: Cells | null,
): PublicCaseView {
  return {
    id: spec.id,
    kind: spec.kind,
    hypothetical: true,
    story: {
      outlet: spec.outlet,
      draftHeadline: spec.draftHeadline,
      context: spec.context,
    },
    programs: { A: spec.programA, B: spec.programB },
    levels: spec.levels.map((level) => ({ id: level.id, label: level.label })),
    table: cloneCells(table),
    start: spec.kind === "build" ? cloneCells(spec.start) : null,
    controlEnd: control ? cloneCells(control) : null,
    objective: spec.objective,
    commit: {
      question: spec.question,
      metric: spec.metric,
      metricKind: spec.metricKind,
      claimToEvaluate: spec.claim,
      headlineOptions: tokens.headline.map((row) => ({
        token: row.token,
        label: headlineLabel(row.index, spec.metric),
      })),
      evidenceOptions: tokens.evidence.map((row) => ({
        token: row.token,
        label: limitationAt(row.index),
      })),
      rows: [
        ...spec.levels.map((level) => ({ id: level.id, label: level.label })),
        { id: "overall", label: "Combined" },
      ],
    },
    last_seq: lastSeq,
    interactive,
    hintsEnabled,
    breakdownStartsClosed: spec.kind !== "build",
  };
}

function parseAction(value: unknown): Action | null {
  if (!isRecord(value) || typeof value.type !== "string") return null;
  if (value.type === "move") {
    if (!hasOnly(value, ["type", "program", "passFrom", "passTo"])) return null;
    if (value.program !== "A" && value.program !== "B") return null;
    if (typeof value.passFrom !== "string" || typeof value.passTo !== "string") return null;
    return { type: "move", program: value.program, passFrom: value.passFrom, passTo: value.passTo };
  }
  if (
    value.type === "case_open"
    || value.type === "undo"
    || value.type === "redo"
    || value.type === "reset"
    || value.type === "breakdown_open"
    || value.type === "hint_request"
  ) {
    if (!hasOnly(value, ["type"])) return null;
    return { type: value.type };
  }
  return null;
}

function actionAllowed(action: Action, interactive: boolean, hints: boolean): boolean {
  if (action.type === "case_open" || action.type === "breakdown_open") return true;
  if (action.type === "hint_request") return hints;
  return interactive;
}

function lookup(map: Map<string, Stored>, requestId: string, body: unknown): { kind: "hit"; stored: Stored } | { kind: "miss" } | { kind: "conflict" } {
  const existing = map.get(requestId);
  if (!existing) return { kind: "miss" };
  if (existing.digest === stable(body)) return { kind: "hit", stored: existing };
  return { kind: "conflict" };
}

function remember(map: Map<string, Stored>, requestId: string, body: unknown, result: Packet): Packet {
  map.set(requestId, { digest: stable(body), status: result.status, body: result.body });
  return result;
}

function parseCommit(value: unknown): CommitBody | null {
  if (!isRecord(value) || !hasOnly(value, ["comparison", "numbers", "headline", "limitation"])) return null;
  if (value.comparison !== "overall" && value.comparison !== "by_level") return null;
  if (!Array.isArray(value.numbers) || value.numbers.length !== 2) return null;
  const left = value.numbers[0];
  const right = value.numbers[1];
  if (typeof left !== "string" || typeof right !== "string") return null;
  if (typeof value.headline !== "string" || typeof value.limitation !== "string") return null;
  return { comparison: value.comparison, numbers: [left, right], headline: value.headline, limitation: value.limitation };
}

function numbersOk(numbers: [string, string], levelIds: readonly string[]): boolean {
  const parse = (ref: string): { program: ProgramId; level: string } | null => {
    const dot = ref.indexOf(".");
    if (dot <= 0) return null;
    const program = ref.slice(0, dot);
    const level = ref.slice(dot + 1);
    if ((program !== "A" && program !== "B") || !level || level.includes(".")) return null;
    if (level !== "overall" && !levelIds.includes(level)) return null;
    return { program, level };
  };
  const a = parse(numbers[0]);
  const b = parse(numbers[1]);
  if (!a || !b) return false;
  if (a.program === b.program) return false;
  if (a.level !== b.level) return false;
  return true;
}

function tokenIndex(rows: readonly TokenRow[], token: string): 0 | 1 | 2 | 3 | null {
  const row = rows.find((item) => item.token === token);
  return row ? row.index : null;
}

function makeCorrection(spec: PrivateCase, original: Cells, submitted: Cells): Correction {
  if (isPrivateExplanation(spec.explanation)) {
    throw new Error("test explanation must stay on the server");
  }
  return {
    case_id: spec.id,
    original: cloneCells(original),
    submitted: cloneCells(submitted),
    headlines: trueHeadlines(spec, submitted),
    explanation: spec.explanation,
  };
}

function starsFrom(
  logs: readonly { kind: PrivateCase["kind"]; total: number; hints: number; movesToGoal: number | null; minSwaps: number | null; openedBreakdown: boolean }[],
): Stars {
  return {
    right_call: logs.every((log) => log.total >= 3),
    on_your_own: logs.every((log) => log.hints === 0),
    looked_first: logs.every((log) => (
      log.kind === "build"
        ? log.movesToGoal !== null && log.minSwaps !== null && log.movesToGoal <= 2 * log.minSwaps
        : log.openedBreakdown
    )),
  };
}

function applyAction(spec: PrivateCase, runtime: Runtime, action: Action): { rejected: string | null; hint: { id: string; text: string } | null } {
  if (action.type === "case_open") {
    runtime.opened = true;
    return { rejected: null, hint: null };
  }
  if (!runtime.opened) return { rejected: "case_not_open", hint: null };
  if (action.type === "breakdown_open") {
    runtime.openedBreakdown = true;
    return { rejected: null, hint: null };
  }
  if (action.type === "hint_request") {
    const hint = HINTS[runtime.hintsShown];
    if (!hint) return { rejected: "no_hint", hint: null };
    runtime.hintsShown += 1;
    return { rejected: null, hint };
  }
  if (action.type === "undo") {
    const next = historyUndo(runtime.history);
    if (!next) return { rejected: "nothing_to_undo", hint: null };
    runtime.history = next;
    noteGoal(spec, runtime);
    return { rejected: null, hint: null };
  }
  if (action.type === "redo") {
    const next = historyRedo(runtime.history);
    if (!next) return { rejected: "nothing_to_redo", hint: null };
    runtime.history = next;
    noteGoal(spec, runtime);
    return { rejected: null, hint: null };
  }
  if (action.type === "reset") {
    runtime.history = historyReset(spec.start);
    noteGoal(spec, runtime);
    return { rejected: null, hint: null };
  }
  const moved = historyMove(runtime.history, action);
  if (!moved.ok) return { rejected: moved.reason, hint: null };
  runtime.history = moved.history;
  runtime.moveCount += 1;
  noteGoal(spec, runtime);
  return { rejected: null, hint: null };
}

export function createMockWorld(options: MockOptions = {}): MockWorld {
  const clock = { ms: options.startMs ?? Date.parse("2026-12-19T12:00:00.000Z") };
  const studyClose = options.studyCloseAt ?? DEFAULT_CLOSE;
  const invites = new Set(options.invites ?? MOCK_INVITES);
  const studies: Study[] = [];
  const players: Player[] = [];
  let seq = 0;

  const nid = (prefix: string): string => {
    seq += 1;
    return `${prefix}-${seq.toString(16)}-${hashString(`${prefix}:${seq}`).toString(16)}`;
  };

  const resumeCode = (): string => {
    const alphabet = "abcdefghijkmnopqrstuvwxyz23456789";
    let state = hashString(`code:${nid("seed")}`) || 1;
    let out = "";
    for (let i = 0; i < 18; i += 1) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const char = alphabet[state % alphabet.length];
      out += char ?? "a";
    }
    return out;
  };

  const stepsOf = (study: Study): Step[] => {
    const pre: "A" | "B" = study.formOrder === "A_B" ? "A" : "B";
    const post: "A" | "B" = pre === "A" ? "B" : "A";
    const steps: Step[] = [];
    for (const caseId of study.orders[pre]) steps.push({ phase: "pre", formId: pre, caseId });
    for (const caseId of PRACTICE_CASES) steps.push({ phase: "practice", formId: "", caseId });
    for (const caseId of study.orders[post]) steps.push({ phase: "post", formId: post, caseId });
    for (const caseId of study.orders.D) steps.push({ phase: "delayed", formId: "D", caseId });
    return steps;
  };

  const settle = (study: Study, nowMs: number): void => {
    if (study.incomplete || study.delayedDoneAt) return;
    if (study.mainDeadline !== null && nowMs >= study.mainDeadline && !study.mainAccepted && study.postDoneAt === null) {
      study.incomplete = { reason: "main_timeout", at: iso(study.mainDeadline) };
      return;
    }
    if (nowMs >= studyClose && study.postDoneAt === null) {
      if (study.mainDeadline !== null && !study.mainAccepted && study.mainDeadline <= studyClose) {
        study.incomplete = { reason: "main_timeout", at: iso(study.mainDeadline) };
        return;
      }
      study.incomplete = { reason: "core_incomplete", at: iso(studyClose) };
    }
  };

  const nextView = (study: Study, nowMs: number): NextView => {
    settle(study, nowMs);
    if (study.incomplete) {
      return {
        status: "incomplete",
        phase: null,
        form_id: null,
        case_id: null,
        last_seq: study.lastSeq,
        available_at: null,
        main_deadline_at: study.mainDeadline === null ? null : iso(study.mainDeadline),
        terminal_reason: study.incomplete.reason,
        terminal_at: study.incomplete.at,
      };
    }
    const steps = stepsOf(study);
    const step = steps[study.cursor];
    if (!step || study.delayedDoneAt) {
      return {
        status: "complete",
        phase: null,
        form_id: null,
        case_id: null,
        last_seq: study.lastSeq,
        available_at: null,
        main_deadline_at: null,
        terminal_reason: null,
        terminal_at: null,
      };
    }
    if (step.phase === "delayed") {
      const post = study.postDoneAt ?? nowMs;
      const available = post + FORTY_EIGHT_H;
      if (study.postDoneAt === null || nowMs < available) {
        return {
          status: "waiting",
          phase: "delayed",
          form_id: "D",
          case_id: null,
          last_seq: study.lastSeq,
          available_at: iso(available),
          main_deadline_at: null,
          terminal_reason: null,
          terminal_at: null,
        };
      }
      if (nowMs >= studyClose) {
        return {
          status: "delayed_missing",
          phase: "delayed",
          form_id: "D",
          case_id: null,
          last_seq: study.lastSeq,
          available_at: iso(available),
          main_deadline_at: null,
          terminal_reason: null,
          terminal_at: null,
        };
      }
    }
    return {
      status: "active",
      phase: step.phase,
      form_id: step.formId,
      case_id: step.caseId,
      last_seq: study.lastSeq,
      available_at: null,
      main_deadline_at: step.phase === "practice" && study.mainDeadline !== null ? iso(study.mainDeadline) : null,
      terminal_reason: null,
      terminal_at: null,
    };
  };

  const studyByToken = (cookie: string | null): Study | null => {
    const token = readCookie(cookie, "tth_study");
    if (!token) return null;
    return studies.find((study) => study.token === token) ?? null;
  };

  const playerByToken = (cookie: string | null): Player | null => {
    const token = readCookie(cookie, "tth_game");
    if (!token) return null;
    return players.find((player) => player.token === token) ?? null;
  };

  const studyTokens = (study: Study, caseId: string): TokenPack => {
    const existing = study.tokens.get(caseId);
    if (existing) return existing;
    const created = makeTokens(`${study.id}:${caseId}`);
    study.tokens.set(caseId, created);
    return created;
  };

  const runTokens = (run: Run, caseId: string, cache: Map<string, TokenPack>): TokenPack => {
    const existing = cache.get(`${run.id}:${caseId}`);
    if (existing) return existing;
    const created = makeTokens(`${run.id}:${caseId}`);
    cache.set(`${run.id}:${caseId}`, created);
    return created;
  };

  const tokenCache = new Map<string, TokenPack>();

  const request = (method: string, path: string, body: unknown, cookie: string | null): Packet => {
    if (body && stable(body).length > 20_000) return fail(413, "too_large", "The request is too large.");

    if (method === "GET" && path === "/api/health") return packet(200, { ok: true, study_open: false });

    if (method === "POST" && path === "/api/sessions") return createStudy(body);
    const nextMatch = /^\/api\/sessions\/([^/]+)\/next$/.exec(path);
    if (method === "GET" && nextMatch) return studyNext(nextMatch[1] ?? "", cookie);
    const caseMatch = /^\/api\/cases\/([^/]+)$/.exec(path);
    if (method === "GET" && caseMatch) return studyCase(caseMatch[1] ?? "", cookie);
    if (method === "POST" && path === "/api/events") return studyEvents(body, cookie);
    if (method === "POST" && path === "/api/responses") return studyResponses(body, cookie);

    if (method === "POST" && path === "/api/game/sessions") return createGame(body);
    if (method === "GET" && path === "/api/game/map") return gameMap(cookie);
    if (method === "POST" && path === "/api/game/runs") return startRun(body, cookie);
    const runEvents = /^\/api\/game\/runs\/([^/]+)\/events$/.exec(path);
    if (method === "POST" && runEvents) return gameEvents(runEvents[1] ?? "", body, cookie);
    const runResponses = /^\/api\/game\/runs\/([^/]+)\/responses$/.exec(path);
    if (method === "POST" && runResponses) return gameResponses(runResponses[1] ?? "", body, cookie);
    const runGet = /^\/api\/game\/runs\/([^/]+)$/.exec(path);
    if (method === "GET" && runGet) return getRun(runGet[1] ?? "", cookie);

    return fail(404, "not_found", "No such route.");
  };

  const createStudy = (body: unknown): Packet => {
    if (!isRecord(body) || !hasOnly(body, ["participant_code", "consent_version", "consent_accepted"])) {
      return fail(400, "malformed", "The session request has the wrong fields.");
    }
    if (typeof body.participant_code !== "string" || typeof body.consent_version !== "string" || body.consent_version.length === 0) {
      return fail(400, "malformed", "The session request has the wrong fields.");
    }
    if (body.consent_accepted !== true) return fail(400, "consent_required", "Affirmative consent is required. No study record was created.");
    if (!invites.has(body.participant_code)) return fail(401, "unknown_code", "That invitation code is not on the list.");
    const existing = studies.find((study) => study.code === body.participant_code);
    if (existing) {
      const result: StudySessionResult = {
        session_id: existing.id,
        condition: existing.condition,
        form_order: existing.formOrder,
      };
      return packet(200, result, { name: "tth_study", value: existing.token });
    }
    const slot = studies.length;
    const assignment = seededOrder(ASSIGNMENTS, `block-${Math.floor(slot / 4)}`)[slot % 4];
    if (!assignment) return fail(500, "assignment", "The enrollment block could not be built.");
    const id = nid("ses");
    const study: Study = {
      id,
      token: nid("stk"),
      code: body.participant_code,
      condition: assignment.condition,
      formOrder: assignment.formOrder,
      orders: {
        A: seededOrder([...FORM_CASES.A], `${id}:A`),
        B: seededOrder([...FORM_CASES.B], `${id}:B`),
        D: seededOrder([...FORM_CASES.D], `${id}:D`),
      },
      tokens: new Map(),
      lastSeq: 0,
      receipts: new Map(),
      cursor: 0,
      runtime: null,
      mainDeadline: null,
      mainAccepted: false,
      incomplete: null,
      postDoneAt: null,
      delayedDoneAt: null,
    };
    studies.push(study);
    const result: StudySessionResult = { session_id: id, condition: study.condition, form_order: study.formOrder };
    return packet(200, result, { name: "tth_study", value: study.token });
  };

  const studyNext = (id: string, cookie: string | null): Packet => {
    if (readCookie(cookie, "tth_game") && !readCookie(cookie, "tth_study")) return fail(401, "wrong_credential", "A game session cannot open a study.");
    const study = studyByToken(cookie);
    if (!study) return fail(401, "unauthorized", "The study session is missing.");
    if (study.id !== id) return fail(403, "forbidden", "That session belongs to someone else.");
    return packet(200, nextView(study, clock.ms));
  };

  const activeStep = (study: Study, nowMs: number): Step | null => {
    const view = nextView(study, nowMs);
    if (view.status !== "active" || !view.case_id || !view.phase) return null;
    return { phase: view.phase, formId: view.form_id ?? "", caseId: view.case_id };
  };

  const studyCase = (caseId: string, cookie: string | null): Packet => {
    if (readCookie(cookie, "tth_game") && !readCookie(cookie, "tth_study")) return fail(401, "wrong_credential", "A game session cannot open a study.");
    const study = studyByToken(cookie);
    if (!study) return fail(401, "unauthorized", "The study session is missing.");
    const step = activeStep(study, clock.ms);
    if (!step || step.caseId !== caseId) return fail(404, "not_found", "That case is not the current case.");
    if (!study.runtime || study.runtime.caseId !== caseId || !study.runtime.opened) {
      return fail(403, "open_required", "Open the case before reading the table.");
    }
    const spec = getPrivateCase(caseId);
    if (!spec) return fail(404, "not_found", "That case is not the current case.");
    const interactive = spec.kind === "build" && study.condition === "editor";
    const control = study.condition === "worked_example" && spec.controlEnd ? spec.controlEnd : null;
    return packet(200, projectCase(
      spec,
      studyTokens(study, caseId),
      study.runtime.history.current,
      study.lastSeq,
      interactive,
      false,
      control,
    ));
  };

  const studyEvents = (body: unknown, cookie: string | null): Packet => {
    if (readCookie(cookie, "tth_game") && !readCookie(cookie, "tth_study")) return fail(401, "wrong_credential", "A game session cannot open a study.");
    const study = studyByToken(cookie);
    if (!study) return fail(401, "unauthorized", "The study session is missing.");
    if (!isRecord(body) || !hasOnly(body, ["phase", "case_id", "expected_seq", "request_id", "actions"])) {
      return fail(400, "malformed", "The event batch has the wrong fields.");
    }
    if (typeof body.request_id !== "string" || body.request_id.length === 0) return fail(400, "malformed", "The event batch has the wrong fields.");
    const prior = lookup(study.receipts, body.request_id, body);
    if (prior.kind === "hit") return packet(prior.stored.status, prior.stored.body);
    if (prior.kind === "conflict") return fail(409, "conflict", "That request id was already used for a different batch.");
    const view = nextView(study, clock.ms);
    if (view.status === "incomplete") {
      return remember(study.receipts, body.request_id, body, fail(409, "incomplete", "This session can no longer file actions."));
    }
    if (view.status === "waiting") return remember(study.receipts, body.request_id, body, fail(409, "waiting", "The delayed form is not open yet."));
    if (view.status !== "active" || !view.case_id || !view.phase) {
      return remember(study.receipts, body.request_id, body, fail(409, "closed", "There is no open case."));
    }
    if (body.phase !== view.phase || body.case_id !== view.case_id) {
      return remember(study.receipts, body.request_id, body, fail(409, "not_current", "That phase or case is not current."));
    }
    if (body.expected_seq !== study.lastSeq) {
      return remember(study.receipts, body.request_id, body, fail(409, "stale_seq", "The desk is out of date. Reload it."));
    }
    if (!Array.isArray(body.actions) || body.actions.length === 0 || body.actions.length > 20) {
      return fail(400, "malformed", "The event batch has the wrong fields.");
    }
    const actions: Action[] = [];
    for (const item of body.actions) {
      const action = parseAction(item);
      if (!action) return fail(400, "malformed", "An action has the wrong shape.");
      actions.push(action);
    }
    const spec = getPrivateCase(view.case_id);
    if (!spec) return fail(404, "not_found", "That case is not the current case.");
    const interactive = spec.kind === "build" && study.condition === "editor";
    for (const action of actions) {
      if (!actionAllowed(action, interactive, false)) return fail(400, "action_not_allowed", "That action is not available on this case.");
    }
    if (!study.runtime || study.runtime.caseId !== spec.id) study.runtime = freshRuntime(spec);
    const runtime = study.runtime;
    const rejected: { reason: string }[] = [];
    let hint: { id: string; text: string } | null = null;
    for (const action of actions) {
      const applied = applyAction(spec, runtime, action);
      study.lastSeq += 1;
      if (applied.rejected) rejected.push({ reason: applied.rejected });
      if (applied.hint) hint = applied.hint;
      if (action.type === "case_open" && spec.id === "main-coaching" && study.mainDeadline === null) {
        study.mainDeadline = clock.ms + MAIN_BUDGET_MS;
      }
    }
    const result: EventResult = {
      last_seq: study.lastSeq,
      state: cloneCells(runtime.history.current),
      rejected,
      hint,
      main_deadline_at: study.mainDeadline === null ? null : iso(study.mainDeadline),
    };
    return remember(study.receipts, body.request_id, body, packet(200, result));
  };

  const studyResponses = (body: unknown, cookie: string | null): Packet => {
    if (readCookie(cookie, "tth_game") && !readCookie(cookie, "tth_study")) return fail(401, "wrong_credential", "A game session cannot open a study.");
    const study = studyByToken(cookie);
    if (!study) return fail(401, "unauthorized", "The study session is missing.");
    if (!isRecord(body)) return fail(400, "malformed", "The response has the wrong fields.");
    if ("score" in body || "total" in body || "item_scores" in body) return fail(400, "client_score", "Scores are decided on the server.");
    if (isRecord(body.commit) && ("score" in body.commit || "total" in body.commit)) return fail(400, "client_score", "Scores are decided on the server.");
    if (!hasOnly(body, ["phase", "case_id", "expected_seq", "request_id", "commit"])) return fail(400, "malformed", "The response has the wrong fields.");
    if (typeof body.request_id !== "string" || body.request_id.length === 0) return fail(400, "malformed", "The response has the wrong fields.");
    const prior = lookup(study.receipts, body.request_id, body);
    if (prior.kind === "hit") return packet(prior.stored.status, prior.stored.body);
    if (prior.kind === "conflict") return fail(409, "conflict", "That request id was already used for a different filing.");
    const filedAt = clock.ms;
    const view = nextView(study, filedAt);
    if (view.status === "incomplete") {
      return remember(study.receipts, body.request_id, body, fail(409, "incomplete", "This session can no longer file a response."));
    }
    if (view.status === "waiting") return remember(study.receipts, body.request_id, body, fail(409, "waiting", "The delayed form is not open yet."));
    if (view.status !== "active" || !view.phase || !view.case_id) {
      return remember(study.receipts, body.request_id, body, fail(409, "closed", "There is no open case."));
    }
    if (body.phase !== view.phase || body.case_id !== view.case_id || body.expected_seq !== study.lastSeq) {
      return remember(study.receipts, body.request_id, body, fail(409, "stale_seq", "The desk is out of date. Reload it."));
    }
    if (view.phase === "practice" && view.case_id === "main-coaching" && study.mainDeadline !== null && filedAt >= study.mainDeadline && !study.mainAccepted) {
      study.incomplete = { reason: "main_timeout", at: iso(study.mainDeadline) };
      return remember(study.receipts, body.request_id, body, fail(409, "incomplete", "Main practice ended before this filing."));
    }
    const commit = parseCommit(body.commit);
    const spec = getPrivateCase(view.case_id);
    if (!commit || !spec || !numbersOk(commit.numbers, spec.levels.map((level) => level.id))) {
      return fail(400, "malformed", "The filing is incomplete.");
    }
    if (!study.runtime || !study.runtime.opened || study.runtime.caseId !== spec.id) {
      return fail(409, "open_required", "Open the case before filing.");
    }
    const tokens = studyTokens(study, spec.id);
    const headline = tokenIndex(tokens.headline, commit.headline);
    const limitation = tokenIndex(tokens.evidence, commit.limitation);
    if (headline === null || limitation === null) return fail(400, "bad_token", "An option token does not belong to this case.");
    const scoredCells = spec.id === "main-coaching" && study.condition === "worked_example" && spec.controlEnd
      ? spec.controlEnd
      : study.runtime.history.current;
    if (spec.kind === "build" && study.condition === "editor" && !goalMet(spec, scoredCells)) {
      study.lastSeq += 1;
      const retry: ResponseResult = {
        last_seq: study.lastSeq,
        outcome: "retry",
        message: "This table is not ready to file. Change the desk and submit again.",
        correction: null,
        corrections: null,
        stars: null,
        next_case_id: null,
      };
      return remember(study.receipts, body.request_id, body, packet(200, retry));
    }
    const score = scoreCommit({ ...commit, headline, limitation }, spec.key satisfies AnswerKey);
    study.lastSeq += 1;
    study.mainAccepted = study.mainAccepted || (view.phase === "practice" && spec.id === "main-coaching");
    study.cursor += 1;
    const steps = stepsOf(study);
    const upcoming = steps[study.cursor];
    if (view.phase === "post" && (!upcoming || upcoming.phase === "delayed")) study.postDoneAt = filedAt;
    if (view.phase === "delayed" && (!upcoming || upcoming.phase !== "delayed")) study.delayedDoneAt = filedAt;
    const showCorrection = view.phase === "practice" && !isPrivateExplanation(spec.explanation);
    const original = spec.start;
    const correction = showCorrection ? makeCorrection(spec, original, scoredCells) : null;
    study.runtime = null;
    const result: ResponseResult = {
      last_seq: study.lastSeq,
      outcome: "accepted",
      message: showCorrection ? "Filed. The correction is ready." : "Filed. This test does not show a score or a solution.",
      correction,
      corrections: null,
      stars: null,
      next_case_id: upcoming && upcoming.phase !== "delayed" ? upcoming.caseId : null,
    };
    void score;
    return remember(study.receipts, body.request_id, body, packet(200, result));
  };

  const createGame = (body: unknown): Packet => {
    if (!isRecord(body) || typeof body.action !== "string") return fail(400, "malformed", "The game session request has the wrong fields.");
    if (body.action === "resume") {
      if (!hasOnly(body, ["action", "resume_code"])) return fail(400, "malformed", "The game session request has the wrong fields.");
      if (typeof body.resume_code !== "string") return fail(400, "malformed", "The game session request has the wrong fields.");
      const player = players.find((item) => item.code === body.resume_code);
      if (!player) return fail(401, "unknown_code", "That resume code does not match a game.");
      const result: GameSessionResult = { player_id: player.id, mode: player.mode, resume_code: null };
      return packet(200, result, { name: "tth_game", value: player.token });
    }
    if (body.action !== "start" && body.action !== "demo" && body.action !== "judge_demo") {
      return fail(400, "malformed", "The game session request has the wrong fields.");
    }
    if (!hasOnly(body, ["action"])) return fail(400, "malformed", "The game session request has the wrong fields.");
    const mode: GameMode = body.action === "start" ? "coded" : body.action === "demo" ? "demo" : "judge_demo";
    const code = mode === "coded" ? resumeCode() : null;
    const player: Player = {
      id: nid("ply"),
      token: nid("gtk"),
      mode,
      code,
      progress: new Map(),
      runs: [],
      createReceipts: new Map(),
    };
    players.push(player);
    const result: GameSessionResult = { player_id: player.id, mode, resume_code: code };
    return packet(200, result, { name: "tth_game", value: player.token });
  };

  const gameMap = (cookie: string | null): Packet => {
    if (readCookie(cookie, "tth_study") && !readCookie(cookie, "tth_game")) return fail(401, "wrong_credential", "A study session cannot open a game.");
    const player = playerByToken(cookie);
    if (!player) return fail(401, "unauthorized", "The game session is missing.");
    const clientSide = player.mode !== "coded";
    const completed = new Set(player.progress.keys());
    const levels: MapView["levels"] = [];
    for (const levelId of ["1", "2", "3", "4", "5"]) {
      const puzzles = PUZZLES.filter((puzzle) => puzzle.level_id === levelId);
      const first = puzzles[0];
      if (!first) continue;
      levels.push({
        level_id: levelId,
        name: first.level_name,
        puzzles: puzzles.map((puzzle) => ({
          puzzle_id: puzzle.puzzle_id,
          title: puzzle.title,
          locked: clientSide ? null : !isPuzzleUnlocked(puzzle.puzzle_id, completed),
          complete: clientSide ? null : player.progress.has(puzzle.puzzle_id),
          stars: clientSide ? null : player.progress.get(puzzle.puzzle_id) ?? null,
          active: clientSide ? false : player.runs.some((run) => run.puzzleId === puzzle.puzzle_id && !run.done),
        })),
      });
    }
    const view: MapView = {
      content_version: CONTENT_VERSION,
      progress_source: clientSide ? "client" : "server",
      levels,
    };
    return packet(200, view);
  };

  const projectRun = (player: Player, run: Run): Packet => {
    const story = run.stories[run.index] ?? run.stories[run.stories.length - 1];
    if (!story) return fail(404, "not_found", "That run has no story.");
    const spec = getPrivateCase(story.caseId);
    if (!spec) return fail(404, "not_found", "That run has no story.");
    const view = {
      run_id: run.id,
      puzzle_id: run.puzzleId,
      last_seq: run.lastSeq,
      story_index: Math.min(run.index, run.stories.length - 1),
      story_count: run.stories.length,
      case: projectCase(
        spec,
        runTokens(run, spec.id, tokenCache),
        story.runtime.history.current,
        run.lastSeq,
        spec.kind === "build",
        player.mode !== "coded" ? spec.kind === "build" : spec.kind === "build",
        null,
      ),
    };
    view.case.hintsEnabled = spec.kind === "build";
    return packet(200, view);
  };

  const startRun = (body: unknown, cookie: string | null): Packet => {
    if (readCookie(cookie, "tth_study") && !readCookie(cookie, "tth_game")) return fail(401, "wrong_credential", "A study session cannot open a game.");
    const player = playerByToken(cookie);
    if (!player) return fail(401, "unauthorized", "The game session is missing.");
    if (!isRecord(body) || typeof body.puzzle_id !== "string" || typeof body.request_id !== "string" || body.request_id.length === 0) {
      return fail(400, "malformed", "The run request has the wrong fields.");
    }
    if (!hasOnly(body, ["puzzle_id", "request_id"], ["mode"])) return fail(400, "malformed", "The run request has the wrong fields.");
    if ("mode" in body && body.mode !== "judge_demo") return fail(400, "malformed", "The run request has the wrong fields.");
    if (body.mode === "judge_demo" && player.mode !== "judge_demo") return fail(403, "forbidden", "Only the judge preview can use that mode.");
    const prior = lookup(player.createReceipts, body.request_id, body);
    if (prior.kind === "hit") return packet(prior.stored.status, prior.stored.body);
    if (prior.kind === "conflict") return fail(409, "conflict", "That request id was already used for a different run.");
    const puzzle = puzzleById(body.puzzle_id);
    if (!puzzle) return remember(player.createReceipts, body.request_id, body, fail(404, "not_found", "That puzzle is not on the map."));
    if (player.mode === "judge_demo" && puzzle.puzzle_id !== "L2-1") {
      return remember(player.createReceipts, body.request_id, body, fail(403, "forbidden", "The judge preview opens only the main puzzle."));
    }
    if (player.mode === "coded" && !isPuzzleUnlocked(puzzle.puzzle_id, new Set(player.progress.keys()))) {
      return remember(player.createReceipts, body.request_id, body, fail(403, "locked", "Finish the earlier level before this puzzle."));
    }
    const existing = player.runs.find((run) => run.puzzleId === puzzle.puzzle_id && !run.done);
    if (existing) return remember(player.createReceipts, body.request_id, body, projectRun(player, existing));
    const run = createRun(player, puzzle);
    return remember(player.createReceipts, body.request_id, body, projectRun(player, run));
  };

  const createRun = (player: Player, puzzle: PuzzleDef): Run => {
    const run: Run = {
      id: nid("run"),
      playerId: player.id,
      puzzleId: puzzle.puzzle_id,
      stories: puzzle.case_ids.map((caseId) => ({
        caseId,
        runtime: freshRuntime(mustCase(caseId)),
        total: null,
        accepted: false,
      })),
      index: 0,
      lastSeq: 0,
      receipts: new Map(),
      held: [],
      done: false,
    };
    player.runs.push(run);
    return run;
  };

  const mustCase = (id: string): PrivateCase => {
    const spec = getPrivateCase(id);
    if (!spec) throw new Error(`missing case ${id}`);
    return spec;
  };

  const ownedRun = (runId: string, cookie: string | null): { player: Player; run: Run } | Packet => {
    if (readCookie(cookie, "tth_study") && !readCookie(cookie, "tth_game")) return fail(401, "wrong_credential", "A study session cannot open a game.");
    const player = playerByToken(cookie);
    if (!player) return fail(401, "unauthorized", "The game session is missing.");
    const run = player.runs.find((item) => item.id === runId);
    if (!run) return fail(404, "not_found", "That run does not exist.");
    return { player, run };
  };

  const getRun = (runId: string, cookie: string | null): Packet => {
    const owned = ownedRun(runId, cookie);
    if ("status" in owned) return owned;
    return projectRun(owned.player, owned.run);
  };

  const gameEvents = (runId: string, body: unknown, cookie: string | null): Packet => {
    const owned = ownedRun(runId, cookie);
    if ("status" in owned) return owned;
    const { run } = owned;
    if (!isRecord(body) || !hasOnly(body, ["case_id", "expected_seq", "request_id", "actions"])) {
      return fail(400, "malformed", "The event batch has the wrong fields.");
    }
    if (typeof body.request_id !== "string" || body.request_id.length === 0) return fail(400, "malformed", "The event batch has the wrong fields.");
    const prior = lookup(run.receipts, body.request_id, body);
    if (prior.kind === "hit") return packet(prior.stored.status, prior.stored.body);
    if (prior.kind === "conflict") return fail(409, "conflict", "That request id was already used for a different batch.");
    if (run.done) return remember(run.receipts, body.request_id, body, fail(409, "closed", "This puzzle is already filed."));
    const story = run.stories[run.index];
    if (!story || body.case_id !== story.caseId || body.expected_seq !== run.lastSeq) {
      return remember(run.receipts, body.request_id, body, fail(409, "stale_seq", "The desk is out of date. Reload it."));
    }
    if (!Array.isArray(body.actions) || body.actions.length === 0 || body.actions.length > 20) return fail(400, "malformed", "The event batch has the wrong fields.");
    const actions: Action[] = [];
    for (const item of body.actions) {
      const action = parseAction(item);
      if (!action) return fail(400, "malformed", "An action has the wrong shape.");
      actions.push(action);
    }
    const spec = mustCase(story.caseId);
    const hints = spec.kind === "build";
    const interactive = spec.kind === "build";
    for (const action of actions) {
      if (!actionAllowed(action, interactive, hints)) return fail(400, "action_not_allowed", "That action is not available on this case.");
    }
    const rejected: { reason: string }[] = [];
    let hint: { id: string; text: string } | null = null;
    for (const action of actions) {
      const applied = applyAction(spec, story.runtime, action);
      run.lastSeq += 1;
      if (applied.rejected) rejected.push({ reason: applied.rejected });
      if (applied.hint) hint = applied.hint;
    }
    const result: EventResult = {
      last_seq: run.lastSeq,
      state: cloneCells(story.runtime.history.current),
      rejected,
      hint,
      main_deadline_at: null,
    };
    return remember(run.receipts, body.request_id, body, packet(200, result));
  };

  const gameResponses = (runId: string, body: unknown, cookie: string | null): Packet => {
    const owned = ownedRun(runId, cookie);
    if ("status" in owned) return owned;
    const { player, run } = owned;
    if (!isRecord(body)) return fail(400, "malformed", "The response has the wrong fields.");
    if ("score" in body || "total" in body || "item_scores" in body) return fail(400, "client_score", "Scores are decided on the server.");
    if (!hasOnly(body, ["case_id", "expected_seq", "request_id", "commit"])) return fail(400, "malformed", "The response has the wrong fields.");
    if (typeof body.request_id !== "string" || body.request_id.length === 0) return fail(400, "malformed", "The response has the wrong fields.");
    const prior = lookup(run.receipts, body.request_id, body);
    if (prior.kind === "hit") return packet(prior.stored.status, prior.stored.body);
    if (prior.kind === "conflict") return fail(409, "conflict", "That request id was already used for a different filing.");
    if (run.done) return remember(run.receipts, body.request_id, body, fail(409, "closed", "This puzzle is already filed."));
    const story = run.stories[run.index];
    if (!story || body.case_id !== story.caseId || body.expected_seq !== run.lastSeq) {
      return remember(run.receipts, body.request_id, body, fail(409, "stale_seq", "The desk is out of date. Reload it."));
    }
    const spec = mustCase(story.caseId);
    const commit = parseCommit(body.commit);
    if (!commit || !numbersOk(commit.numbers, spec.levels.map((level) => level.id))) return fail(400, "malformed", "The filing is incomplete.");
    if (!story.runtime.opened) return fail(409, "open_required", "Open the case before filing.");
    const tokens = runTokens(run, spec.id, tokenCache);
    const headline = tokenIndex(tokens.headline, commit.headline);
    const limitation = tokenIndex(tokens.evidence, commit.limitation);
    if (headline === null || limitation === null) return fail(400, "bad_token", "An option token does not belong to this case.");
    if (spec.kind === "build" && !goalMet(spec, story.runtime.history.current)) {
      run.lastSeq += 1;
      const retry: ResponseResult = {
        last_seq: run.lastSeq,
        outcome: "retry",
        message: "This table is not ready to file. Change the desk and submit again.",
        correction: null,
        corrections: null,
        stars: null,
        next_case_id: null,
      };
      return remember(run.receipts, body.request_id, body, packet(200, retry));
    }
    const score = scoreCommit({ ...commit, headline, limitation }, spec.key);
    story.total = score.total;
    story.accepted = true;
    run.lastSeq += 1;
    const correction = makeCorrection(spec, spec.start, story.runtime.history.current);
    const last = run.index >= run.stories.length - 1;
    if (!last) {
      run.held.push(correction);
      run.index += 1;
      const next = run.stories[run.index];
      const result: ResponseResult = {
        last_seq: run.lastSeq,
        outcome: "accepted",
        message: "Story filed. Corrections stay hidden until the last story is filed.",
        correction: null,
        corrections: null,
        stars: null,
        next_case_id: next ? next.caseId : null,
      };
      return remember(run.receipts, body.request_id, body, packet(200, result));
    }
    run.done = true;
    const corrections = run.stories.length > 1 ? [...run.held, correction] : null;
    const logs = run.stories.map((item) => {
      const itemSpec = mustCase(item.caseId);
      return {
        kind: itemSpec.kind,
        total: item.total ?? 0,
        hints: item.runtime.hintsShown,
        movesToGoal: item.runtime.movesToGoal,
        minSwaps: itemSpec.minSwaps,
        openedBreakdown: item.runtime.openedBreakdown,
      };
    });
    const earned = starsFrom(logs);
    let stars: Stars | null = null;
    if (player.mode === "coded") {
      const existing = player.progress.get(run.puzzleId);
      if (!existing) player.progress.set(run.puzzleId, earned);
      stars = player.progress.get(run.puzzleId) ?? earned;
    } else if (player.mode === "demo") {
      stars = earned;
    }
    const result: ResponseResult = {
      last_seq: run.lastSeq,
      outcome: "accepted",
      message: "Puzzle filed.",
      correction: corrections ? null : correction,
      corrections,
      stars,
      next_case_id: null,
    };
    return remember(run.receipts, body.request_id, body, packet(200, result));
  };

  let studyCookie: string | null = null;
  let gameCookie: string | null = null;

  const cookieHeader = (): string | null => {
    const parts: string[] = [];
    if (studyCookie) parts.push(`tth_study=${studyCookie}`);
    if (gameCookie) parts.push(`tth_game=${gameCookie}`);
    return parts.length > 0 ? parts.join("; ") : null;
  };

  const call = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    const result = request(method, path, body ?? null, cookieHeader());
    if (result.setCookie?.name === "tth_study") studyCookie = result.setCookie.value;
    if (result.setCookie?.name === "tth_game") gameCookie = result.setCookie.value;
    if (result.status >= 400) {
      const error = isRecord(result.body) ? result.body : {};
      const code = typeof error.error === "string" ? error.error : "error";
      const message = typeof error.message === "string" ? error.message : "Request failed.";
      throw new ApiError(result.status, code, message);
    }
    return result.body as T;
  };

  const client: ApiClient = {
    mode: "mock",
    health: () => call("GET", "/api/health"),
    createStudySession: (body) => call<StudySessionResult>("POST", "/api/sessions", body),
    studyNext: (sessionId) => call<NextView>("GET", `/api/sessions/${sessionId}/next`),
    getCase: (_sessionId, caseId) => call<PublicCaseView>("GET", `/api/cases/${caseId}`),
    postStudyEvents: (_sessionId, body) => call<EventResult>("POST", "/api/events", body),
    postStudyResponse: (_sessionId, body) => call<ResponseResult>("POST", "/api/responses", body),
    createGameSession: (body) => call<GameSessionResult>("POST", "/api/game/sessions", body),
    gameMap: () => call<MapView>("GET", "/api/game/map"),
    startRun: (body) => call("POST", "/api/game/runs", body),
    getRun: (runId) => call("GET", `/api/game/runs/${runId}`),
    postRunEvents: (runId, body) => call("POST", `/api/game/runs/${runId}/events`, body),
    postRunResponse: (runId, body) => call("POST", `/api/game/runs/${runId}/responses`, body),
  };

  return {
    client,
    request,
    setNow(ms: number) {
      clock.ms = ms;
    },
    advance(ms: number) {
      clock.ms += ms;
    },
    now: () => clock.ms,
    studyCount: () => studies.length,
    codedStars(playerId: string) {
      const player = players.find((item) => item.id === playerId);
      if (!player || player.mode !== "coded") return null;
      return Object.fromEntries(player.progress.entries());
    },
  };
}

