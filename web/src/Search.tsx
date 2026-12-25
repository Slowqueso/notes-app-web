import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

export type SearchHit = { id: string; title: string; note_date: string; snippet: string };

const ENTITIES: Record<string, string> = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&amp;": "&" };
const decode = (t: string) => t.replace(/&(?:lt|gt|quot|#39|amp);/g, (e) => ENTITIES[e]!);

/** The API's snippet is escaped text with <mark> as the only markup; parse it into plain parts (never raw HTML). */
export function snippetParts(snippet: string): { text: string; mark: boolean }[] {
  return snippet
    .split(/(<mark>.*?<\/mark>)/gs)
    .filter((p) => p !== "")
    .map((p) =>
      p.startsWith("<mark>") ? { text: decode(p.slice(6, -7)), mark: true } : { text: decode(p), mark: false },
    );
}

export function SearchResults({ hits, onSelect }: { hits: SearchHit[]; onSelect: (id: string) => void }) {
  if (hits.length === 0) return <p>No matches.</p>;
  return (
    <ul className="search-results">
      {hits.map((h) => (
        <li key={h.id}>
          <button onClick={() => onSelect(h.id)}>
            <strong>{h.title}</strong> <small>{h.note_date}</small>
            <span className="snippet">
              {snippetParts(h.snippet).map((p, i) => (p.mark ? <mark key={i}>{p.text}</mark> : p.text))}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function SearchBox({ onSelect }: { onSelect: (id: string) => void }) {
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQ(input.trim()), 250);
    return () => clearTimeout(t);
  }, [input]);

  const { data, isError } = useQuery({
    queryKey: ["search", q],
    enabled: q !== "",
    queryFn: async (): Promise<SearchHit[]> => {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error(`search failed: ${res.status}`);
      return res.json();
    },
  });

  return (
    <div role="search" className="search">
      <input
        type="search"
        aria-label="Search notes"
        placeholder="Search notes"
        value={input}
        onChange={(e) => setInput(e.target.value)}
      />
      {isError && <p role="alert">Search failed.</p>}
      {q !== "" && data && <SearchResults hits={data} onSelect={onSelect} />}
    </div>
  );
}
