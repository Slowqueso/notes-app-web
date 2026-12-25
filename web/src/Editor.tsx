import { ConflictBanner } from "./ConflictBanner";
import { type ConflictChoice, parseSaveConflict, resolveConflict } from "./conflict";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { MarkdownPreview } from "./MarkdownPreview";
import { NoteDateControl } from "./NoteDateControl";
import { NOTES_QUERY_KEY } from "./Sidebar";
import { localToday } from "./today";
import { TRASH_QUERY_KEY } from "./Trash";
import { TrashedBanner } from "./TrashedBanner";

export type Note = {
  id: string;
  title: string;
  body: string;
  note_date: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  version: number;
};

export type SaveStatus = "idle" | "unsaved" | "saving" | "saved" | "error" | "conflict" | "trashed";

const AUTOSAVE_DELAY_MS = 800;

const STATUS_LABEL: Record<SaveStatus, string> = {
  idle: "",
  unsaved: "Unsaved changes",
  saving: "Saving…",
  saved: "Saved",
  error: "Error saving. Will retry on next edit.",
  conflict: "Conflict: this note changed elsewhere.",
  trashed: "This note was moved to Trash elsewhere.",
};

/**
 * A blank new Note creates nothing on the server: the first save (POST) only happens on the first
 * non-empty edit. After that, saves PATCH with the last known version.
 */
export function NoteEditor({ initial, onDeleted }: { initial?: Note; onDeleted?: () => void }) {
  const [body, setBody] = useState(initial?.body ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [view, setView] = useState<"edit" | "split" | "preview">("edit");
  const queryClient = useQueryClient();

  const noteRef = useRef<{ id: string; version: number } | null>(
    initial ? { id: initial.id, version: initial.version } : null,
  );
  const [noteDate, setNoteDate] = useState(initial?.note_date ?? localToday());
  const dateRef = useRef(noteDate);
  const dateChosen = useRef(false); // until the Owner picks a date, a new Note takes today's date as of its first save
  const savedDate = useRef<string | null>(initial?.note_date ?? null); // null until the Note exists
  const latestBody = useRef(body);
  const savedBody = useRef<string | null>(initial?.body ?? null);
  const inFlight = useRef(false);
  const trashed = useRef(false);
  const conflict = useRef<Note | null>(null); // latest server copy while a conflict (or remote trashing) is unresolved
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const save = useCallback(async () => {
    clearTimeout(timer.current);
    if (inFlight.current || conflict.current || trashed.current) return; // the running save re-checks when it finishes
    inFlight.current = true;
    try {
      for (;;) {
        const text = latestBody.current;
        const existing = noteRef.current;
        if (!existing && !dateChosen.current && dateRef.current !== localToday()) {
          dateRef.current = localToday(); // the tab was left open past midnight
          setNoteDate(dateRef.current);
        }
        const date = dateRef.current;
        if (text === savedBody.current && date === savedDate.current) return;
        if (!existing && text.trim() === "") return; // untouched / still empty: nothing server-side
        setStatus("saving");
        const res = existing
          ? await fetch(`/api/notes/${existing.id}`, {
              method: "PATCH",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ body: text, note_date: date, version: existing.version }),
            })
          : await fetch("/api/notes", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ body: text, note_date: date }),
            });
        if (res.status === 409) {
          const c = parseSaveConflict((await res.json()) as { error?: string; note: Note });
          conflict.current = c.note;
          return setStatus(c.kind); // "trashed" must not be treated as a retryable version conflict
        }
        if (!res.ok) return setStatus("error");
        const note = (await res.json()) as Note;
        noteRef.current = { id: note.id, version: note.version };
        savedBody.current = text;
        savedDate.current = date;
        setTitle(note.title);
        void queryClient.invalidateQueries({ queryKey: NOTES_QUERY_KEY }); // refresh the sidebar
        if (latestBody.current === text && dateRef.current === date) return setStatus("saved");
      }
    } catch {
      setStatus("error");
    } finally {
      inFlight.current = false;
    }
  }, [queryClient]);

  const deleteNote = async () => {
    const existing = noteRef.current;
    if (!existing) return;
    trashed.current = true; // stop autosave from touching a trashed Note
    clearTimeout(timer.current);
    const res = await fetch(`/api/notes/${existing.id}`, { method: "DELETE" });
    if (!res.ok) {
      trashed.current = false;
      return setStatus("error");
    }
    void queryClient.invalidateQueries({ queryKey: NOTES_QUERY_KEY });
    onDeleted?.();
  };

  const adopt = (choice: ConflictChoice, latest: Note) => {
    const r = resolveConflict(choice, latest, latestBody.current);
    conflict.current = null;
    noteRef.current = { id: latest.id, version: r.version };
    savedBody.current = r.savedBody;
    latestBody.current = r.body;
    setBody(r.body);
    setTitle(latest.title);
    if (r.saveAfter) void save();
    else setStatus("saved");
  };

  const resolve = (choice: ConflictChoice) => {
    if (conflict.current) adopt(choice, conflict.current);
  };

  // The Note was trashed in another tab. Restore it (then keep the local text), or move the local text to a new Note.
  const resolveTrashed = async (choice: "restore" | "new-note") => {
    const trashedNote = conflict.current;
    if (!trashedNote) return;
    if (choice === "new-note") {
      conflict.current = null;
      noteRef.current = null;
      savedBody.current = null;
      savedDate.current = null;
      setTitle("");
      void save();
      return;
    }
    try {
      const res = await fetch(`/api/trash/${trashedNote.id}/restore`, { method: "POST" });
      if (!res.ok) return setStatus("error");
      void queryClient.invalidateQueries({ queryKey: TRASH_QUERY_KEY });
      adopt("keep-mine", (await res.json()) as Note);
    } catch {
      setStatus("error");
    }
  };

  const scheduleSave = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(save, AUTOSAVE_DELAY_MS);
  };

  const onChange = (value: string) => {
    setBody(value);
    latestBody.current = value;
    if (conflict.current) return; // autosave stays paused until the Owner resolves the conflict
    if (value === savedBody.current || (!noteRef.current && value.trim() === "")) {
      clearTimeout(timer.current);
      setStatus(noteRef.current ? "saved" : "idle");
      return;
    }
    setStatus("unsaved");
    scheduleSave();
  };

  const onDateChange = (date: string) => {
    setNoteDate(date);
    dateRef.current = date;
    dateChosen.current = true;
    if (conflict.current || !noteRef.current) return; // a not-yet-created Note takes the date with its first save
    setStatus("unsaved");
    scheduleSave();
  };

  // Flush a pending save when leaving the editor.
  useEffect(() => () => {
    clearTimeout(timer.current);
    void save();
  }, [save]);

  return (
    <section>
      <header>
        <strong>{title || (noteRef.current ? "Untitled" : "New note")}</strong>{" "}
        <NoteDateControl value={noteDate} onChange={onDateChange} />{" "}
        <span role="status" aria-live="polite" data-status={status}>
          {STATUS_LABEL[status]}
        </span>
      </header>
      {noteRef.current && <button onClick={() => void deleteNote()}>Delete</button>}
      <div role="group" aria-label="View">
        {(["edit", "split", "preview"] as const).map((v) => (
          <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>
            {v}
          </button>
        ))}
      </div>
      {status === "conflict" && <ConflictBanner onResolve={resolve} />}
      {status === "trashed" && <TrashedBanner onResolve={(c) => void resolveTrashed(c)} />}
      <div className="panes">
      {view !== "preview" && (
      <textarea
        aria-label="Note body"
        autoFocus
        value={body}
        placeholder="Write markdown…"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
            e.preventDefault();
            void save();
          }
        }}
      />
      )}
      {view !== "edit" && (
        <div className="pane">
          <MarkdownPreview source={body} />
        </div>
      )}
      </div>
    </section>
  );
}
