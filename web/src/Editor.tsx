import { ConflictBanner } from "./ConflictBanner";
import { type ConflictChoice, resolveConflict } from "./conflict";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { MarkdownPreview } from "./MarkdownPreview";
import { NoteDateControl } from "./NoteDateControl";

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

export type SaveStatus = "idle" | "unsaved" | "saving" | "saved" | "error" | "conflict";

const AUTOSAVE_DELAY_MS = 800;

/** Today's calendar date in the browser's local timezone, as YYYY-MM-DD. */
export function localToday(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

const STATUS_LABEL: Record<SaveStatus, string> = {
  idle: "",
  unsaved: "Unsaved changes",
  saving: "Saving…",
  saved: "Saved",
  error: "Error saving. Will retry on next edit.",
  conflict: "Conflict: this note changed elsewhere.",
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
  const savedDate = useRef<string | null>(initial?.note_date ?? null); // null until the Note exists
  const latestBody = useRef(body);
  const savedBody = useRef<string | null>(initial?.body ?? null);
  const inFlight = useRef(false);
  const trashed = useRef(false);
  const conflict = useRef<Note | null>(null); // latest server copy while a conflict is unresolved
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const save = useCallback(async () => {
    clearTimeout(timer.current);
    if (inFlight.current || conflict.current || trashed.current) return; // the running save re-checks when it finishes
    inFlight.current = true;
    try {
      for (;;) {
        const text = latestBody.current;
        const existing = noteRef.current;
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
          conflict.current = ((await res.json()) as { note: Note }).note;
          return setStatus("conflict");
        }
        if (!res.ok) return setStatus("error");
        const note = (await res.json()) as Note;
        noteRef.current = { id: note.id, version: note.version };
        savedBody.current = text;
        savedDate.current = date;
        setTitle(note.title);
        void queryClient.invalidateQueries({ queryKey: ["notes"] }); // refresh the sidebar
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
    void queryClient.invalidateQueries({ queryKey: ["notes"] });
    onDeleted?.();
  };

  const resolve = (choice: ConflictChoice) => {
    const latest = conflict.current;
    if (!latest) return;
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
    clearTimeout(timer.current);
    timer.current = setTimeout(save, AUTOSAVE_DELAY_MS);
  };

  const onDateChange = (date: string) => {
    setNoteDate(date);
    dateRef.current = date;
    if (conflict.current || !noteRef.current) return; // a not-yet-created Note takes the date with its first save
    setStatus("unsaved");
    clearTimeout(timer.current);
    timer.current = setTimeout(save, AUTOSAVE_DELAY_MS);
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
