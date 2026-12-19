import type { AppContext } from "./context.js";
import {
  isMediator,
  isOverallCorrect,
  isReversal,
  isTestEligibleFalseAlarm,
  misleadingHeadlineIds,
} from "./content.js";
import { buildCsv, type CsvValue } from "./csv.js";
import { readTransaction } from "./db.js";
import {
  deriveStatus,
  engineEventsFromRows,
  formsForSession,
  stepKey,
} from "./study.js";
import type {
  Case,
  Commit,
  ResponseRow,
  StoredEventRow,
  StudyPhase,
  StudySessionRow,
} from "./types.js";
import { HttpError, iso } from "./util.js";
import { createZip } from "./zip.js";

export const EXPORT_HEADER = [
  "session_id",
  "condition",
  "form_order",
  "content_version",
  "protocol_version",
  "phase",
  "form_id",
  "case_id",
  "comparison",
  "numbers",
  "headline",
  "limitation",
  "score_comparison",
  "score_numbers",
  "score_headline",
  "score_limitation",
  "total",
  "is_reversal",
  "is_overall_correct",
  "is_mediator",
  "false_alarm",
  "opened_breakdown",
  "seconds_on_case",
  "seconds_to_goal",
  "moves_to_goal",
  "moves",
  "rejected_moves",
  "resets",
  "hints",
  "hours_since_post",
] as const;

export const ENROLLMENT_HEADER = [
  "session_id",
  "condition",
  "form_order",
  "content_version",
  "protocol_version",
  "snapshot_at",
  "status",
  "main_deadline_at",
  "incomplete_at",
  "incomplete_reason",
  "post_done_at",
  "delayed_done_at",
  "accepted_count",
] as const;

function canonicalNumbersInProgramOrder(numbers: readonly [string, string]): string {
  const a = numbers.find((r) => r.startsWith("A."));
  const b = numbers.find((r) => r.startsWith("B."));
  if (a && b) return `${a}|${b}`;
  return `${numbers[0]}|${numbers[1]}`;
}

function formIdForResponse(session: StudySessionRow, phase: StudyPhase): "" | "A" | "B" | "D" {
  if (phase === "practice") return "";
  const forms = formsForSession(session);
  if (phase === "pre") return forms.pre;
  if (phase === "post") return forms.post;
  return forms.delayed;
}

export interface SnapshotExport {
  snapshotAt: number;
  exportCsv: string;
  enrollmentCsv: string;
  zip: Buffer;
}

/**
 * Produce export.csv and enrollment.csv from ONE consistent SQLite read snapshot.
 * Replays stored events and re-scores every accepted response against the frozen
 * content pack, refusing export (500 export_integrity_error) if any stored score,
 * total, or response-to-event link has been tampered with.
 */
export function buildExportSnapshot(ctx: AppContext): SnapshotExport {
  return readTransaction(ctx.db, () => {
    const snapshotAt = ctx.now();
    const sessions = ctx.db
      .prepare(
        `SELECT s.*, ab.condition AS condition, ab.form_order AS form_order
         FROM sessions s
         JOIN assignment_blocks ab ON ab.block = s.block AND ab.slot = s.slot
         ORDER BY s.created_at ASC, s.id ASC`,
      )
      .all() as unknown as StudySessionRow[];

    const allEvents = ctx.db
      .prepare(`SELECT * FROM events ORDER BY session_id ASC, seq ASC`)
      .all() as unknown as StoredEventRow[];

    const allResponses = ctx.db
      .prepare(`SELECT * FROM responses ORDER BY session_id ASC, submit_seq ASC`)
      .all() as unknown as ResponseRow[];

    const sessionIds = new Set(sessions.map((s) => s.id));
    for (const r of allResponses) {
      if (!sessionIds.has(r.session_id)) {
        throw new HttpError(500, "export_integrity_error", { reason: "orphan_response" });
      }
    }

    const eventsBySession = new Map<string, StoredEventRow[]>();
    for (const ev of allEvents) {
      const list = eventsBySession.get(ev.session_id);
      if (list) list.push(ev);
      else eventsBySession.set(ev.session_id, [ev]);
    }

    const responsesBySession = new Map<string, ResponseRow[]>();
    for (const r of allResponses) {
      const list = responsesBySession.get(r.session_id);
      if (list) list.push(r);
      else responsesBySession.set(r.session_id, [r]);
    }

    const enrollmentRows: CsvValue[][] = [];
    const exportRows: CsvValue[][] = [];

    for (const session of sessions) {
      if (session.content_version !== ctx.content.manifest.content_version) {
        throw new HttpError(500, "export_integrity_error", { reason: "content_version_mismatch" });
      }
      const sResponses = responsesBySession.get(session.id) ?? [];
      const sEvents = eventsBySession.get(session.id) ?? [];
      const lastSeq = sEvents.length > 0 ? sEvents[sEvents.length - 1]!.seq : 0;

      const derived = deriveStatus(ctx, session, sResponses, lastSeq, snapshotAt);
      const effectiveIncompleteAt =
        derived.status === "incomplete" ? (derived.at ?? session.incomplete_at) : null;
      const effectiveIncompleteReason =
        derived.status === "incomplete" ? (derived.reason ?? session.incomplete_reason) : null;
      const effectivePostDoneAt =
        derived.status === "incomplete" ? null : (derived.derivedPostDoneAt ?? session.post_done_at);
      const effectiveDelayedDoneAt =
        derived.status === "complete"
          ? (derived.derivedDelayedDoneAt ?? session.delayed_done_at)
          : null;

      enrollmentRows.push([
        session.id,
        session.condition,
        session.form_order,
        session.content_version,
        session.protocol_version,
        iso(snapshotAt),
        derived.status,
        iso(session.main_deadline_at),
        iso(effectiveIncompleteAt),
        effectiveIncompleteReason ?? "",
        iso(effectivePostDoneAt),
        iso(effectiveDelayedDoneAt),
        sResponses.length,
      ]);

      // Group events by phase|case_id for replay & metrics
      const caseEventsMap = new Map<string, StoredEventRow[]>();
      for (const ev of sEvents) {
        const key = stepKey(ev.phase, ev.case_id);
        const list = caseEventsMap.get(key);
        if (list) list.push(ev);
        else caseEventsMap.set(key, [ev]);
      }

      // Determine delayed hours_since_post from post_done_at to first delayed case_open
      const delayedEvents = sEvents.filter((ev) => ev.phase === "delayed" && ev.type === "case_open");
      const firstDelayedOpenTs =
        delayedEvents.length > 0 ? Math.min(...delayedEvents.map((e) => e.ts)) : null;
      const postDoneRef = effectivePostDoneAt ?? session.post_done_at;
      const hoursSincePostValue =
        postDoneRef !== null && firstDelayedOpenTs !== null
          ? Number(((firstDelayedOpenTs - postDoneRef) / (60 * 60 * 1000)).toFixed(6))
          : null;

      for (const resp of sResponses) {
        const kase = ctx.content.cases.get(resp.case_id) as Case | undefined;
        if (!kase) {
          throw new HttpError(500, "export_integrity_error", { reason: "unknown_case" });
        }
        const caseRows = caseEventsMap.get(stepKey(resp.phase, resp.case_id)) ?? [];
        const submitEv = caseRows.find((e) => e.seq === resp.submit_seq && e.type === "commit_submit");
        if (!submitEv) {
          throw new HttpError(500, "export_integrity_error", { reason: "missing_submit_event" });
        }

        const engineEvents = engineEventsFromRows(caseRows);
        const replay = ctx.engine.replay(kase, session.condition, engineEvents);
        if (kase.kind === "build" && !ctx.engine.checkGoal(replay.state, kase.goal).met) {
          throw new HttpError(500, "export_integrity_error", { reason: "build_goal_not_met_on_replay" });
        }

        const commit = JSON.parse(resp.commit_json) as Commit;
        const storedScores = JSON.parse(resp.item_scores) as {
          comparison: number;
          numbers: number;
          headline: number;
          limitation: number;
        };
        const recomputed = ctx.engine.scoreCommit(commit, kase.answerKey);

        if (
          storedScores.comparison !== recomputed.comparison ||
          storedScores.numbers !== recomputed.numbers ||
          storedScores.headline !== recomputed.headline ||
          storedScores.limitation !== recomputed.limitation ||
          resp.total !== recomputed.total
        ) {
          throw new HttpError(500, "export_integrity_error", {
            reason: "score_mismatch",
            case_id: resp.case_id,
          });
        }

        const m = ctx.engine.metrics(engineEvents);
        const openedFlag = m.opened_breakdown ? 1 : 0;
        if (resp.opened_breakdown !== openedFlag) {
          throw new HttpError(500, "export_integrity_error", { reason: "opened_breakdown_mismatch" });
        }

        const misleading = new Set(misleadingHeadlineIds(kase));
        const falseAlarm: CsvValue = isTestEligibleFalseAlarm(kase)
          ? commit.comparison === "by_level" || misleading.has(commit.headline)
            ? 1
            : 0
          : "";

        const isTest = resp.phase !== "practice";
        const isBuild = kase.kind === "build";
        const isEditorBuild = isBuild && session.condition === "editor";

        exportRows.push([
          session.id,
          session.condition,
          session.form_order,
          session.content_version,
          session.protocol_version,
          resp.phase,
          formIdForResponse(session, resp.phase),
          resp.case_id,
          commit.comparison,
          canonicalNumbersInProgramOrder(commit.numbers),
          commit.headline,
          commit.limitation,
          recomputed.comparison,
          recomputed.numbers,
          recomputed.headline,
          recomputed.limitation,
          recomputed.total,
          isReversal(kase) ? 1 : 0,
          isOverallCorrect(kase) ? 1 : 0,
          isMediator(kase) ? 1 : 0,
          falseAlarm,
          isTest ? openedFlag : "",
          m.seconds_on_case ?? "",
          isEditorBuild ? (m.seconds_to_goal ?? "") : "",
          isEditorBuild ? (m.moves_to_goal ?? "") : "",
          isEditorBuild ? m.moves : "",
          isEditorBuild ? m.rejected_moves : "",
          isEditorBuild ? m.resets : "",
          m.hints,
          resp.phase === "delayed" ? (hoursSincePostValue ?? "") : "",
        ]);
      }
    }

    const exportCsv = buildCsv(EXPORT_HEADER, exportRows);
    const enrollmentCsv = buildCsv(ENROLLMENT_HEADER, enrollmentRows);
    const zip = createZip(
      [
        { name: "export.csv", data: Buffer.from(exportCsv, "utf8") },
        { name: "enrollment.csv", data: Buffer.from(enrollmentCsv, "utf8") },
      ],
      new Date(snapshotAt),
    );
    return { snapshotAt, exportCsv, enrollmentCsv, zip };
  });
}
