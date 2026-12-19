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
  ResumeNotice,
  WaitingPanel,
} from "./panels";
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

export function App({ client, store }: { client: ApiClient | null; store?: KeyValueStore }) {
  const [stage, setStage] = useState<Stage>({ page: "home" });
  const [fault, setFault] = useState<string | null>(null);
  const [inviteHint, setInviteHint] = useState<string | null>(null);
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
      next: { ...next, last_seq: opened.last_seq, main_deadline_at: opened.main_deadline_at },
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
    setStage({
      page: judge ? "judge-play" : "game-play",
      session,
      run,
      desk: freshDesk(run.case, opened.last_seq, opened.state, null),
    });
  };

  const sendEvent = async (actions: Action[]) => {
    if (!client || busy.current) return;
    const current = stageRef.current;
    if (!hasDesk(current)) return;
    const desk = current.desk;
    busy.current = true;
    patch((latest) => (hasDesk(latest) ? { ...latest, desk: { ...latest.desk, busy: true, error: null } } : latest));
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
      patch((latest) => (hasDesk(latest) ? { ...latest, desk: { ...latest.desk, busy: false, error: message } } : latest));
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
      patch((latest) => {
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
      });
    } catch (error) {
      const message = faultText(error);
      patch((latest) => (hasDesk(latest) ? { ...latest, desk: { ...latest.desk, busy: false, error: message } } : latest));
    } finally {
      busy.current = false;
    }
  };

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
      await openMap(current.session, null);
    } catch (error) {
      setFault(faultText(error));
    }
  };

  const page: Page = stage.page === "study" ? "study" : stage.page;
  const desk = hasDesk(stage) ? stage.desk : null;
  const run = stage.page === "game-play" || stage.page === "judge-play" ? stage.run : null;

  return (
    <Shell page={page}>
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
          onStudy={() => setStage({ page: "consent", notice: null })}
        />
      ) : null}
      {stage.page === "consent" ? (
        <ConsentForm
          inviteHint={inviteHint}
          notice={stage.notice}
          onDecline={() => setStage({ page: "consent", notice: "No study record was created." })}
          onAccept={(code) => {
            if (!client) return;
            void client.createStudySession({
              participant_code: code,
              consent_version: CONSENT_VERSION,
              consent_accepted: true,
            }).then((session) => loadStudy(session.session_id))
              .catch((error: unknown) => setFault(faultText(error)));
          }}
        />
      ) : null}
      {stage.page === "demo-intro" ? (
        <DemoIntro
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
            onExit={() => setStage({ page: "home" })}
            onOpen={(puzzleId) => {
              void openRun(stage.session, puzzleId, false).catch((error: unknown) => setFault(faultText(error)));
            }}
          />
        </>
      ) : null}
      {stage.page === "study" && stage.next.status === "waiting" ? <WaitingPanel next={stage.next} /> : null}
      {stage.page === "study" && stage.next.status === "incomplete" ? <IncompletePanel next={stage.next} /> : null}
      {stage.page === "study" && stage.next.status === "delayed_missing" ? <DelayedMissingPanel /> : null}
      {stage.page === "study" && stage.next.status === "complete" ? <CompletePanel /> : null}
      {stage.page === "study" && stage.next.status === "active" && stage.next.phase ? (
        <p>{phaseLabel(stage.next.phase)}</p>
      ) : null}
      {stage.page === "judge-play" ? <JudgeBanner /> : null}
      {run && run.story_count > 1 ? <p>Story {run.story_index + 1} of {run.story_count}</p> : null}
      {desk ? (
        <>
          <Desk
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
              patch((latest) => (hasDesk(latest) ? { ...latest, desk: { ...latest.desk, selection: { kind: "idle" } } } : latest));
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
            showStars={showsStars(page)}
          />
          {desk.locked ? (
            <button type="button" onClick={() => { void continueOn(); }}>
              {stage.page === "judge-play" && !desk.nextCaseId
                ? "Leave the preview"
                : desk.nextCaseId
                  ? "Next story"
                  : stage.page === "study"
                    ? "Continue"
                    : "Back to the level map"}
            </button>
          ) : null}
        </>
      ) : null}
    </Shell>
  );
}

function phaseLabel(phase: Phase): string {
  if (phase === "pre") return "Pre-test";
  if (phase === "practice") return "Main practice";
  if (phase === "post") return "Post-test";
  return "Delayed form";
}
