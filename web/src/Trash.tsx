import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { NOTES_QUERY_KEY } from "./Sidebar";

export type TrashedNote = { id: string; title: string; note_date: string; deleted_at: string };

export const TRASH_QUERY_KEY = ["trash"] as const;

export function TrashList({
  notes,
  onRestore,
  onPurge,
  onEmpty,
}: {
  notes: TrashedNote[];
  onRestore: (id: string) => void;
  onPurge: (id: string) => void;
  onEmpty: () => void;
}) {
  if (notes.length === 0) return <p>Trash is empty.</p>;
  return (
    <>
      <button onClick={onEmpty}>Empty trash</button>
      <ul>
        {notes.map((n) => (
          <li key={n.id}>
            {n.title} <small>({n.note_date})</small>{" "}
            <button onClick={() => onRestore(n.id)}>Restore</button>{" "}
            <button onClick={() => onPurge(n.id)}>Delete forever</button>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Trash view: nothing here is purged automatically; the Owner restores or purges explicitly. */
export function TrashView() {
  const queryClient = useQueryClient();
  const { data, isPending, isError } = useQuery({
    queryKey: TRASH_QUERY_KEY,
    gcTime: 0,
    queryFn: async (): Promise<TrashedNote[]> => {
      const res = await fetch("/api/trash");
      if (!res.ok) throw new Error(`trash failed: ${res.status}`);
      return res.json();
    },
  });
  const trashAction = useMutation({
    mutationFn: async (req: { url: string; method: string; confirm?: string }) => {
      if (req.confirm && !window.confirm(req.confirm)) return;
      const res = await fetch(req.url, { method: req.method });
      if (!res.ok) throw new Error(`${req.method} ${req.url} failed: ${res.status}`);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: TRASH_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: NOTES_QUERY_KEY });
    },
  });

  return (
    <section aria-label="Trash">
      <h2>Trash</h2>
      {isPending && <p>Loading…</p>}
      {isError && <p role="alert">Could not load Trash.</p>}
      {trashAction.isError && <p role="alert">That action failed.</p>}
      {data && (
        <TrashList
          notes={data}
          onRestore={(id) => trashAction.mutate({ url: `/api/trash/${id}/restore`, method: "POST" })}
          onPurge={(id) =>
            trashAction.mutate({ url: `/api/trash/${id}`, method: "DELETE", confirm: "Permanently delete this note?" })
          }
          onEmpty={() =>
            trashAction.mutate({ url: "/api/trash", method: "DELETE", confirm: "Permanently delete everything in Trash?" })
          }
        />
      )}
    </section>
  );
}
