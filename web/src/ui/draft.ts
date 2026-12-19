import type { CommitBody, Comparison } from "../types";

export type Draft = {
  comparison: Comparison | null;
  rowId: string | null;
  headline: string | null;
  limitation: string | null;
};

export const EMPTY_DRAFT: Draft = {
  comparison: null,
  rowId: null,
  headline: null,
  limitation: null,
};

export function draftToCommit(draft: Draft): CommitBody | null {
  if (!draft.comparison || !draft.rowId || !draft.headline || !draft.limitation) return null;
  return {
    comparison: draft.comparison,
    numbers: [`A.${draft.rowId}`, `B.${draft.rowId}`],
    headline: draft.headline,
    limitation: draft.limitation,
  };
}

export type Submission = { id: string; digest: string };

export function submissionFor(previous: Submission | null, body: CommitBody, nextId: () => string): Submission {
  const digest = JSON.stringify(body);
  if (previous && previous.digest === digest) return previous;
  return { id: nextId(), digest };
}

/** Reuse the id only when the commit and the sequence are both unchanged. */
export function filingRequestId(
  previous: Submission | null,
  commit: CommitBody,
  expectedSeq: number,
  nextId: () => string,
): Submission {
  const digest = JSON.stringify({ expectedSeq, commit });
  if (previous && previous.digest === digest) return previous;
  const minted = submissionFor(null, commit, nextId);
  return { id: minted.id, digest };
}
