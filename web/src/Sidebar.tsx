import { useQuery } from "@tanstack/react-query";
import { localToday } from "./Editor";

export type NoteSummary = { id: string; title: string; note_date: string };

export const NOTES_QUERY_KEY = ["notes"] as const;

/** Groups an already-ordered list into consecutive days, always including today first. */
export function groupByDay(notes: NoteSummary[], today: string) {
  const days: { date: string; notes: NoteSummary[] }[] = [{ date: today, notes: [] }];
  for (const n of notes) {
    let day = days.find((d) => d.date === n.note_date);
    if (!day) days.push((day = { date: n.note_date, notes: [] }));
    day.notes.push(n);
  }
  // Future-dated days sort above today; the API order already puts newest day first.
  return days.sort((a, b) => (a.date < b.date ? 1 : -1));
}

export function NotesSidebar({
  selectedId,
  onSelect,
}: {
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const { data, isPending, isError } = useQuery({
    queryKey: NOTES_QUERY_KEY,
    queryFn: async (): Promise<NoteSummary[]> => {
      const res = await fetch("/api/notes");
      if (!res.ok) throw new Error(`list failed: ${res.status}`);
      return res.json();
    },
  });
  const today = localToday();

  return (
    <nav aria-label="Notes by day">
      {isPending && <p>Loading…</p>}
      {isError && <p role="alert">Could not load notes.</p>}
      {data &&
        groupByDay(data, today).map((day) => (
          <section key={day.date}>
            <h2>{day.date === today ? `Today (${day.date})` : day.date}</h2>
            {day.notes.length === 0 ? (
              <p>No notes yet.</p>
            ) : (
              <ul>
                {day.notes.map((n) => (
                  <li key={n.id}>
                    <button
                      onClick={() => onSelect(n.id)}
                      aria-current={n.id === selectedId ? "true" : undefined}
                    >
                      {n.title}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
    </nav>
  );
}
