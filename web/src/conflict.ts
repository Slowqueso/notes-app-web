export type ConflictChoice = "reload" | "keep-mine";

/** What the editor should adopt after the Owner resolves an edit conflict (ADR-0003). */
export type Resolution = {
  body: string;
  /** The server's text, so the editor can tell whether local text differs from it. */
  savedBody: string;
  /** Version to send with the next save. */
  version: number;
  /** True when the Owner's text must be saved over the latest version. */
  saveAfter: boolean;
};

export function resolveConflict(
  choice: ConflictChoice,
  latest: { body: string; version: number },
  localBody: string,
): Resolution {
  const base = { savedBody: latest.body, version: latest.version };
  return choice === "reload"
    ? { ...base, body: latest.body, saveAfter: false }
    : { ...base, body: localBody, saveAfter: true };
}

/** What a 409 from PATCH means: a version conflict, or the Note was moved to Trash elsewhere (read-only until restored). */
export type SaveConflict<N> = { kind: "conflict" | "trashed"; note: N };

export function parseSaveConflict<N>(body: { error?: string; note: N }): SaveConflict<N> {
  return { kind: body.error === "trashed" ? "trashed" : "conflict", note: body.note };
}
