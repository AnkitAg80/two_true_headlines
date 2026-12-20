import { changePage, previewMove } from "./interaction";
import { PUZZLES, puzzleById } from "../unlock";
import { useEffect, useRef, useState } from "react";
import { selectSeat, type Seat } from "../selection";
import {
  ApiError,
  type Action,
  type ApiClient,
  type Cells,
  type Correction,
  type EventResult,
  type GameSessionResult,
  type MapView,
  type NextView,
  type Phase,
  type PublicCaseView,
  type ResponseResult,
  type RunView,
  type Stars,
} from "../types";
import { CONSENT_VERSION } from "../version";
import { Desk } from "./Desk";
import { demoSave, memoryStore, presentMap, type KeyValueStore } from "./demoStore";
import { draftToCommit, EMPTY_DRAFT, filingRequestId, type Draft, type Submission } from "./draft";
import { Home } from "./Home";
import { MapView as MapScreen } from "./MapView";
import {
  CodeForm,
  CompletePanel,
  ConsentForm,
  DelayedMissingPanel,
  DemoIntro,
  IncompletePanel,
  JudgeBanner,
  ParticipantCodeNotice,
  ResumeNotice,
  WaitingPanel,
} from "./panels";
import { PHASE_COUNT, stepLabel } from "./progress";
import { Shell } from "./Shell";
import { showsStars, type Page } from "./surfaces";

type DeskModel = {
  view: PublicCaseView;
  cells: Cells;
  showGroups: boolean;
  selection: { kind: "idle" } | { kind: "pass"; program: "A" | "B"; levelId: string };
  busy: boolean;
  locked: boolean;
  error: string | null;
  status: string | null;
  toast?: string;
  hint: string | null;
  goalRevealed: boolean;
  goalMet: boolean;
  deadline: string | null;
  workedStep: 1 | 2 | 3 | null;
  draft: Draft;
  filing: Submission | null;
  correction: Correction | null;
  corrections: Correction[] | null;
  stars: Stars | null;
  seq: number;
  nextCaseId: string | null;
};

type Stage =
  | { page: "home" }
  | { page: "consent"; notice: string | null }
  | { page: "demo-intro" }
  | { page: "code"; error: string | null }
  | { page: "map"; session: GameSessionResult; map: MapView; resumeNote: string | null; warning: string | null }
  | { page: "study"; sessionId: string; next: NextView; desk: DeskModel | null }
  | { page: "study-code"; sessionId: string; code: string }
  | { page: "game-play" | "judge-play"; session: GameSessionResult; run: RunView; desk: DeskModel };

function freshDesk(view: PublicCaseView, seq: number, cells: Cells, deadline: string | null): DeskModel {
  const worked = view.controlEnd !== null && !view.interactive;
  return {
    view: { ...view, table: cells, last_seq: seq },
    cells,
    showGroups: !view.breakdownStartsClosed,
    selection: { kind: "idle" },
    busy: false,
    locked: false,
    error: null,
    status: null,
    hint: null,
    goalRevealed: false,
    goalMet: false,
    deadline,
    workedStep: worked ? 1 : null,
    draft: EMPTY_DRAFT,
    filing: null,
    correction: null,
    corrections: null,
    stars: null,
    seq,
    nextCaseId: null,
  };
}

function reasonText(reason: string): string {
  switch (reason) {
    case "no_pass":
      return "That group has no pass to move.";
    case "no_failure":
      return "That group has no failure to receive a pass.";
    case "nothing_to_undo":
      return "There is nothing to undo.";
    case "nothing_to_redo":
      return "There is nothing to redo.";
    case "same_level":
      return "Choose a different group.";
    case "unknown_level":
      return "That group is not on this desk.";
    case "unknown_program":
      return "That program is not on this desk.";
    default:
      return "That move was not applied.";
  }
}

function faultText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "The desk could not reach the server.";
}

type WithDesk =
  | { page: "study"; sessionId: string; next: NextView; desk: DeskModel }
  | { page: "game-play" | "judge-play"; session: GameSessionResult; run: RunView; desk: DeskModel };

function hasDesk(stage: Stage): stage is WithDesk {
  return (stage.page === "study" || stage.page === "game-play" || stage.page === "judge-play") && stage.desk !== null;
}

function defaultStore(): KeyValueStore {
  if (typeof localStorage !== "undefined") return localStorage;
  return memoryStore();
}

export function initialStage(hash: string): Stage {
  return hash === "#study" ? { page: "consent", notice: null } : { page: "home" };
}

export function App({ client, store }: { client: ApiClient | null; store?: KeyValueStore }) {
  const [stage, setStage] = useState<Stage>(() => initialStage(typeof window === "undefined" ? "" : location.hash));
  useEffect(() => {
    const navigate = () => setStage(current => {
      if (current.page === "home" || current.page === "consent") return initialStage(location.hash);
      return current;
    });
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  const [opening, setOpening] = useState(false);
  const [fault, setFault] = useState<string | null>(null);
  const [inviteHint, setInviteHint] = useState<string | null>(null);
  const [studyOpen, setStudyOpen] = useState(false);
  const step = useRef<{ phase: Phase | null; caseId: string | null; n: number }>({ phase: null, caseId: null, n: 0 });
  useEffect(() => {
    if (!client) return;
    let active = true;
    void client.health().then((h) => { if (active) setStudyOpen(h.study_open === true); }).catch(() => undefined);
    return () => { active = false; };
  }, [client]);
  useEffect(() => {
    if (import.meta.env.VITE_API === "live") return;
    if (client?.mode !== "mock") return;
    let active = true;
    void import("../mock/inviteHint").then((mod) => {
      if (active) setInviteHint(mod.MOCK_INVITE_HINT);
    });
    return () => {
      active = false;
    };
  }, [client]);
  const storeRef = useRef<KeyValueStore | null>(null);
  if (!storeRef.current) storeRef.current = store ?? defaultStore();
  const ids = useRef(0);
  const busy = useRef(false);
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const nextId = () => {
    ids.current += 1;
    return `ui-${ids.current}`;
  };

  const patch = (recipe: (current: Stage) => Stage) => {
    setStage((current) => recipe(current));
  };

  const loadStudy = async (sessionId: string) => {
    if (!client) return;
    setFault(null);
    const next = await client.studyNext(sessionId);
    if (next.status !== "active" || !next.phase || !next.case_id) {
      setStage({ page: "study", sessionId, next, desk: null });
      return;
    }
    const phase: Phase = next.phase;
    const caseId = next.case_id;
    if (step.current.caseId !== caseId) {
      step.current = { phase, caseId, n: step.current.phase === phase ? step.current.n + 1 : 1 };
    }
    const position = { phase_index: next.phase_index ?? step.current.n, phase_count: next.phase_count ?? PHASE_COUNT[phase] };
    const opened = await client.postStudyEvents(sessionId, {
      phase,
      case_id: caseId,
      expected_seq: next.last_seq,
      request_id: nextId(),
      actions: [{ type: "case_open" }],
    });
    const view = await client.getCase(sessionId, caseId);
    setStage({
      page: "study",
      sessionId,
      next: { ...next, ...position, last_seq: opened.last_seq, main_deadline_at: opened.main_deadline_at },
      desk: freshDesk(view, opened.last_seq, opened.state, opened.main_deadline_at),
    });
  };

  const openMap = async (session: GameSessionResult, resumeNote: string | null) => {
    if (!client) return;
    const raw = await client.gameMap();
    const shown = presentMap(raw, storeRef.current ?? memoryStore());
    setStage({ page: "map", session, map: shown.map, resumeNote, warning: shown.warning });
  };

  const openRun = async (session: GameSessionResult, puzzleId: string, judge: boolean) => {
    if (!client) return;
    setFault(null);
    setOpening(true);
    try {
    const started = await client.startRun(
      judge
        ? { puzzle_id: puzzleId, request_id: nextId(), mode: "judge_demo" }
        : { puzzle_id: puzzleId, request_id: nextId() },
    );
    const opened = await client.postRunEvents(started.run_id, {
      case_id: started.case.id,
      expected_seq: started.last_seq,
      request_id: nextId(),
      actions: [{ type: "case_open" }],
    });
    const run = await client.getRun(started.run_id);
    await changePage(() => setStage({
      page: judge ? "judge-play" : "game-play",
      session,
      run,
      desk: freshDesk(run.case, opened.last_seq, opened.state, null),
    }));
    } finally { setOpening(false); }
  };

  const sendEvent = async (actions: Action[]) => {
    if (!client || busy.current) return;
    const current = stageRef.current;
    if (!hasDesk(current) || current.desk.locked) return;
    const desk = current.desk;
    const action = actions[0];
    if (action?.type === "breakdown_open" && desk.showGroups) return;
    busy.current = true;
    const preview = action?.type === "move" ? previewMove(desk.cells, action) : desk.cells;
    patch(latest => hasDesk(latest) ? { ...latest, desk: {
      ...latest.desk, busy: true, cells: preview, error: null, toast: "",
      selection: { kind: "idle" },
    } } : latest);
    try {
      let result: EventResult;
      if (current.page === "study") {
        if (!current.next.phase || !current.next.case_id) throw new ApiError(409, "closed", "There is no open case.");
        result = await client.postStudyEvents(current.sessionId, {
          phase: current.next.phase,
          case_id: current.next.case_id,
          expected_seq: desk.seq,
          request_id: nextId(),
          actions,
        });
      } else {
        result = await client.postRunEvents(current.run.run_id, {
          case_id: desk.view.id,
          expected_seq: desk.seq,
          request_id: nextId(),
          actions,
        });
      }
      const rejected = result.rejected.map((item) => reasonText(item.reason)).join(" ");
      patch((latest) => {
        if (!hasDesk(latest)) return latest;
        return {
          ...latest,
          desk: {
            ...latest.desk,
            busy: false,
            cells: result.state,
            toast: rejected ? "" : action?.type === "undo" ? "Swap undone" :
              action?.type === "redo" ? "Swap restored" : action?.type === "reset" ? "Table reset" : "",
            status: null,
            goalRevealed: false,
            seq: result.last_seq,
            view: { ...latest.desk.view, table: result.state, last_seq: result.last_seq },
            deadline: result.main_deadline_at ?? latest.desk.deadline,
            hint: result.hint?.text ?? latest.desk.hint,
            error: rejected || null,
            showGroups: actions.some((action) => action.type === "breakdown_open") && !rejected ? true : latest.desk.showGroups,
            selection: { kind: "idle" },
          },
        };
      });
    } catch (error) {
      const message = faultText(error);
      patch((latest) => (hasDesk(latest) ? { ...latest, desk: { ...latest.desk, cells: desk.cells, busy: false, error: message } } : latest));
    } finally {
      busy.current = false;
    }
  };

  const onSelect = (seat: Seat) => {
    const current = stageRef.current;
    if (!hasDesk(current) || current.desk.locked) return;
    const picked = selectSeat(current.desk.selection, seat);
    patch((latest) => (
      hasDesk(latest)
        ? { ...latest, desk: { ...latest.desk, selection: picked.selection, error: picked.error } }
        : latest
    ));
    if (picked.move) {
      void sendEvent([{ type: "move", program: picked.move.program, passFrom: picked.move.passFrom, passTo: picked.move.passTo }]);
    }
  };

  const onSubmit = async () => {
    if (!client || busy.current) return;
    const current = stageRef.current;
    if (!hasDesk(current) || current.desk.locked) return;
    const commit = draftToCommit(current.desk.draft);
    if (!commit) {
      patch((latest) => (
        hasDesk(latest)
          ? { ...latest, desk: { ...latest.desk, error: "Choose a comparison, a row, a headline, and a consideration." } }
          : latest
      ));
      return;
    }
    const filing = filingRequestId(current.desk.filing, commit, current.desk.seq, nextId);
    const desk = current.desk;
    busy.current = true;
    patch((latest) => (hasDesk(latest) ? { ...latest, desk: { ...latest.desk, busy: true, error: null, filing } } : latest));
    try {
      let result: ResponseResult;
      if (current.page === "study") {
        if (!current.next.phase || !current.next.case_id) throw new ApiError(409, "closed", "There is no open case.");
        result = await client.postStudyResponse(current.sessionId, {
          phase: current.next.phase,
          case_id: current.next.case_id,
          expected_seq: desk.seq,
          request_id: filing.id,
          commit,
        });
      } else {
        result = await client.postRunResponse(current.run.run_id, {
          case_id: desk.view.id,
          expected_seq: desk.seq,
          request_id: filing.id,
          commit,
        });
      }
      const finished = result.outcome === "accepted" && !result.next_case_id;
      if (current.page !== "study") {
        demoSave(
          storeRef.current ?? memoryStore(),
          current.session.mode,
          current.run.puzzle_id,
          result.stars,
          finished,
        );
      }
      const reveal = result.outcome === "accepted" && current.desk.view.kind !== "test" ? changePage : (fn: () => void) => fn();
      await reveal(() => patch((latest) => {
        if (!hasDesk(latest)) return latest;
        const build = latest.desk.view.kind === "build";
        return {
          ...latest,
          desk: {
            ...latest.desk,
            busy: false,
            seq: result.last_seq,
            filing,
            status: result.message,
            error: null,
            locked: result.outcome === "accepted",
            goalRevealed: build ? true : latest.desk.goalRevealed,
            goalMet: build ? result.outcome === "accepted" : false,
            correction: result.correction,
            corrections: result.corrections,
            stars: result.stars,
            nextCaseId: result.next_case_id,
          },
        };
      }));
    } catch (error) {
      const message = faultText(error);
      patch((latest) => (hasDesk(latest) ? { ...latest, desk: { ...latest.desk, busy: false, error: message } } : latest));
    } finally {
      busy.current = false;
    }
  };

  const nextPuzzle = stage.page === "game-play" && stage.desk.locked && !stage.desk.nextCaseId
    ? PUZZLES[PUZZLES.findIndex(p => p.puzzle_id === stage.run.puzzle_id) + 1] : undefined;
  const continueOn = async () => {
    const current = stageRef.current;
    if (!client || !hasDesk(current)) return;
    try {
      if (current.page === "study") {
        await loadStudy(current.sessionId);
        return;
      }
      if (current.desk.nextCaseId) {
        const opened = await client.postRunEvents(current.run.run_id, {
          case_id: current.desk.nextCaseId,
          expected_seq: current.desk.seq,
          request_id: nextId(),
          actions: [{ type: "case_open" }],
        });
        const run = await client.getRun(current.run.run_id);
        setStage({
          page: current.page,
          session: current.session,
          run,
          desk: freshDesk(run.case, opened.last_seq, opened.state, null),
        });
        return;
      }
      if (current.page === "judge-play") {
        setStage({ page: "home" });
        return;
      }
      if (nextPuzzle && client) {
        const { map } = presentMap(await client.gameMap(), storeRef.current ?? memoryStore());
        if (map.levels.some(level => level.puzzles.some(p => p.puzzle_id === nextPuzzle.puzzle_id && !p.locked && !p.complete))) {
          await openRun(current.session, nextPuzzle.puzzle_id, false);
          return;
        }
        setStage({ page: "map", session: current.session, resumeNote: null, warning: null, map });
        return;
      }
      await openMap(current.session, null);
    } catch (error) {
      setFault(faultText(error));
    }
  };

  const page: Page = stage.page === "study" || stage.page === "study-code" ? "study" : stage.page;
  const scrollKey = `${stage.page}|${hasDesk(stage) ? stage.desk.view.id : ""}`;
  useEffect(() => {
    if (typeof window !== "undefined" && typeof window.scrollTo === "function") window.scrollTo({ top: 0 });
  }, [scrollKey]);
  const desk = hasDesk(stage) ? stage.desk : null;
  const run = stage.page === "game-play" || stage.page === "judge-play" ? stage.run : null;

  const goHome =
    stage.page === "home"
      ? undefined
      : () => {
          // Study progress lives on the server; leaving is safe, but say so.
          if (page === "study" && typeof window !== "undefined" && !window.confirm("Leave the study? Your progress is saved. Come back with the same code to continue.")) return;
          if (location.hash === "#study") history.replaceState(null, "", location.pathname + location.search);
          setFault(null);
          setStage({ page: "home" });
        };

  return (
    <Shell page={page} onHome={goHome} puzzle={stage.page === "game-play" ? puzzleById(stage.run.puzzle_id) : null} stars={desk?.stars}>
      {opening && <div className="press-loading" role="status">Preparing your story…
        <span className="skel" aria-hidden="true"><i /><i /><i /><i /></span>
      </div>}
      {fault ? <p role="alert">{fault}</p> : null}
      {stage.page === "home" ? (
        <Home
          ready={client !== null}
          onCoded={() => setStage({ page: "code", error: null })}
          onDemo={() => setStage({ page: "demo-intro" })}
          onJudge={() => {
            if (!client) return;
            void client.createGameSession({ action: "judge_demo" })
              .then((session) => openRun(session, "L2-1", true))
              .catch((error: unknown) => setFault(faultText(error)));
          }}
        />
      ) : null}
      {stage.page === "consent" ? (
        <ConsentForm
          inviteHint={inviteHint}
          notice={stage.notice}
          studyOpen={studyOpen}
          onBack={goHome}
          onDecline={() => setStage({ page: "consent", notice: "No study record was created." })}
          onAccept={(code) => {
            if (!client) return;
            void client.createStudySession({
              participant_code: code,
              consent_version: CONSENT_VERSION,
              consent_accepted: true,
            }).then((session) => {
              if (session.participant_code && code === "") {
                setStage({ page: "study-code", sessionId: session.session_id, code: session.participant_code });
                return undefined;
              }
              return loadStudy(session.session_id);
            })
              .catch((error: unknown) => setFault(faultText(error)));
          }}
        />
      ) : null}
      {stage.page === "demo-intro" ? (
        <DemoIntro
          onBack={() => setStage({ page: "home" })}
          onBegin={() => {
            if (!client) return;
            void client.createGameSession({ action: "demo" })
              .then((session) => openMap(session, null))
              .catch((error: unknown) => setFault(faultText(error)));
          }}
        />
      ) : null}
      {stage.page === "code" ? (
        <CodeForm
          error={stage.error}
          onBack={() => setStage({ page: "home" })}
          onStart={() => {
            if (!client) return;
            void client.createGameSession({ action: "start" })
              .then((session) => openMap(session, session.resume_code))
              .catch((error: unknown) => setFault(faultText(error)));
          }}
          onResume={(code) => {
            if (!client) return;
            void client.createGameSession({ action: "resume", resume_code: code })
              .then((session) => openMap(session, null))
              .catch((error: unknown) => setStage({ page: "code", error: faultText(error) }));
          }}
        />
      ) : null}
      {stage.page === "map" ? (
        <>
          {stage.resumeNote ? (
            <ResumeNotice code={stage.resumeNote} onHide={() => setStage({ ...stage, resumeNote: null })} />
          ) : null}
          {stage.warning ? <p role="status">{stage.warning}</p> : null}
          <MapScreen
            map={stage.map}
            onOpen={(puzzleId) => {
              void openRun(stage.session, puzzleId, false).catch((error: unknown) => setFault(faultText(error)));
            }}
          />
        </>
      ) : null}
      {stage.page === "study-code" ? (
        <ParticipantCodeNotice
          code={stage.code}
          onContinue={() => {
            const sessionId = stage.sessionId;
            void loadStudy(sessionId).catch((error: unknown) => setFault(faultText(error)));
          }}
        />
      ) : null}
      {stage.page === "study" && stage.next.status === "waiting" ? <WaitingPanel next={stage.next} /> : null}
      {stage.page === "study" && stage.next.status === "incomplete" ? <IncompletePanel next={stage.next} /> : null}
      {stage.page === "study" && stage.next.status === "delayed_missing" ? <DelayedMissingPanel /> : null}
      {stage.page === "study" && stage.next.status === "complete" ? <CompletePanel /> : null}
      {stage.page === "study" && stage.next.status === "active" && stage.next.phase ? (
        <p>{phaseLabel(stage.next.phase, stage.next.phase_index, stage.next.phase_count)}</p>
      ) : null}
      {stage.page === "judge-play" ? <JudgeBanner /> : null}
      {run && run.story_count > 1 ? <p>Story {run.story_index + 1} of {run.story_count}</p> : null}
      {desk ? (
        <>
          <Desk key={desk.view.id}
            toast={desk.toast}
            onSwap={(program, passFrom, passTo) => { void sendEvent([{ type: "move", program, passFrom, passTo }]); }}
            view={desk.view}
            cells={desk.cells}
            showGroups={desk.showGroups}
            selection={desk.selection}
            busy={desk.busy}
            locked={desk.locked}
            error={desk.error}
            status={desk.status}
            hint={desk.hint}
            goalRevealed={desk.goalRevealed}
            goalMet={desk.goalMet}
            deadline={desk.deadline}
            workedStep={desk.workedStep}
            onWorkedStep={(step) => {
              patch((latest) => (hasDesk(latest) ? { ...latest, desk: { ...latest.desk, workedStep: step } } : latest));
            }}
            onSelect={onSelect}
            onClear={() => {
              patch((latest) => (hasDesk(latest) ? { ...latest, desk: { ...latest.desk, selection: { kind: "idle" }, error: null } } : latest));
            }}
            onUndo={() => { void sendEvent([{ type: "undo" }]); }}
            onRedo={() => { void sendEvent([{ type: "redo" }]); }}
            onReset={() => { void sendEvent([{ type: "reset" }]); }}
            onHint={() => { void sendEvent([{ type: "hint_request" }]); }}
            onBreakdown={() => { void sendEvent([{ type: "breakdown_open" }]); }}
            draft={desk.draft}
            onDraft={(draft) => {
              patch((latest) => (hasDesk(latest) ? { ...latest, desk: { ...latest.desk, draft } } : latest));
            }}
            onSubmit={() => { void onSubmit(); }}
            correction={desk.correction}
            corrections={desk.corrections}
            stars={desk.stars}
            game={page === "game-play" || page === "judge-play" || (stage.page === "study" && stage.next.phase === "practice")}
            showStars={showsStars(page)}
          />
          {!desk.locked && (stage.page === "game-play" || stage.page === "judge-play") ? (
            <button
              type="button"
              onClick={() => {
                if (stage.page === "judge-play") setStage({ page: "home" });
                else void openMap(stage.session, null).catch((error: unknown) => setFault(faultText(error)));
              }}
            >
              {stage.page === "judge-play" ? "Leave the preview" : "Back to the level map"}
            </button>
          ) : null}
          {desk.locked ? (
            <button className="primary continue" type="button" onClick={() => { void continueOn(); }}>
              {stage.page === "judge-play" && !desk.nextCaseId
                ? "Leave the preview"
                : desk.nextCaseId
                  ? "Next story"
                  : stage.page === "study"
                    ? "Continue"
                    : nextPuzzle ? "Next puzzle" : "Back to the level map"}
            </button>
          ) : null}
        </>
      ) : null}
    </Shell>
  );
}

function phaseLabel(phase: Phase, index?: number, count?: number): string {
  return stepLabel(phase, index ?? 1, count ?? PHASE_COUNT[phase]);
}
