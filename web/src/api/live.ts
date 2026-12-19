import { ApiError, type ApiClient, type EventResult, type GameSessionResult, type MapView, type NextView, type PublicCaseView, type ResponseResult, type RunView, type StudySessionResult } from "../types";

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    credentials: "include",
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      parsed = null;
    }
  }
  if (!response.ok) {
    const record = parsed && typeof parsed === "object" ? parsed as Record<string, unknown> : {};
    const code = typeof record.error === "string" ? record.error : "error";
    const message = typeof record.message === "string" ? record.message : response.statusText || "Request failed.";
    throw new ApiError(response.status, code, message);
  }
  return parsed as T;
}

/** Live route client. Field names match the frozen route contract. */
export function createLiveClient(): ApiClient {
  return {
    mode: "live",
    health: () => call("GET", "/api/health"),
    createStudySession: (body) => call<StudySessionResult>("POST", "/api/sessions", body),
    studyNext: (sessionId) => call<NextView>("GET", `/api/sessions/${encodeURIComponent(sessionId)}/next`),
    getCase: (_sessionId, caseId) => call<PublicCaseView>("GET", `/api/cases/${encodeURIComponent(caseId)}`),
    postStudyEvents: (_sessionId, body) => call<EventResult>("POST", "/api/events", body),
    postStudyResponse: (_sessionId, body) => call<ResponseResult>("POST", "/api/responses", body),
    createGameSession: (body) => call<GameSessionResult>("POST", "/api/game/sessions", body),
    gameMap: () => call<MapView>("GET", "/api/game/map"),
    startRun: (body) => call<RunView>("POST", "/api/game/runs", body),
    getRun: (runId) => call<RunView>("GET", `/api/game/runs/${encodeURIComponent(runId)}`),
    postRunEvents: (runId, body) => call<EventResult>("POST", `/api/game/runs/${encodeURIComponent(runId)}/events`, body),
    postRunResponse: (runId, body) => call<ResponseResult>("POST", `/api/game/runs/${encodeURIComponent(runId)}/responses`, body),
  };
}
