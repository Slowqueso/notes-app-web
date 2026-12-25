import { useQuery } from "@tanstack/react-query";
import { type Note, NoteEditor } from "./Editor";

/** Loads a Note by id, then mounts the editor on it. Remount (via key) to switch Notes. */
export function OpenNote({ id, onDeleted }: { id: string; onDeleted?: () => void }) {
  const { data, isError } = useQuery({
    queryKey: ["note", id],
    gcTime: 0,
    queryFn: async (): Promise<Note> => {
      const res = await fetch(`/api/notes/${id}`);
      if (!res.ok) throw new Error(`load failed: ${res.status}`);
      return res.json();
    },
  });
  if (isError) return <p role="alert">Could not open this note.</p>;
  if (!data) return <p>Loading…</p>;
  return <NoteEditor key={id} initial={data} onDeleted={onDeleted} />;
}
