import { type FormEvent, useEffect, useState } from "react";
import { NoteEditor } from "./Editor";
import { OpenNote } from "./OpenNote";
import { SearchBox } from "./Search";
import { NotesSidebar } from "./Sidebar";
import { TrashView } from "./Trash";

type Status = "loading" | "signed-out" | "signed-in";

export function App() {
  const [status, setStatus] = useState<Status>("loading");
  const [editorKey, setEditorKey] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [showTrash, setShowTrash] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => setStatus(r.ok ? "signed-in" : "signed-out"))
      .catch(() => setStatus("signed-out"));
  }, []);

  if (status === "loading") return <main>Loading…</main>;
  if (status === "signed-out") return <Login onSignedIn={() => setStatus("signed-in")} />;

  return (
    <main className="app">
      <h1>Notes</h1>
      <div className="toolbar">
        <button
          className="menu-button"
          aria-label="Toggle notes list"
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen((o) => !o)}
        >
          Menu
        </button>
        <button onClick={() => {
          setShowTrash(false);
          setOpenId(null);
          setEditorKey((k) => k + 1);
          setDrawerOpen(false);
        }}>New note</button>
        <a className="button" href="/api/export" download>Export</a>
        <button onClick={() => { setShowTrash((t) => !t); setDrawerOpen(false); }} aria-pressed={showTrash}>Trash</button>
        <button
          onClick={async () => {
            await fetch("/api/auth/logout", { method: "POST" });
            setStatus("signed-out");
          }}
        >
          Sign out
        </button>
      </div>
      <div className="layout">
        <div className="sidebar" data-open={drawerOpen}>
          <SearchBox onSelect={(id) => { setShowTrash(false); setOpenId(id); setDrawerOpen(false); }} />
          <NotesSidebar selectedId={openId} onSelect={(id) => { setShowTrash(false); setOpenId(id); setDrawerOpen(false); }} />
        </div>
        {drawerOpen && <div className="scrim" onClick={() => setDrawerOpen(false)} />}
        <div className="content">
          {showTrash ? <TrashView /> : openId ? <OpenNote id={openId} onDeleted={() => { setOpenId(null); setEditorKey((k) => k + 1); }} /> : <NoteEditor key={editorKey} />}
        </div>
      </div>
    </main>
  );
}

function Login({ onSignedIn }: { onSignedIn: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (res.ok) return onSignedIn();
    setError(res.status === 429 ? "Too many attempts. Try again later." : "Wrong password.");
  }

  return (
    <main>
      <h1>Sign in</h1>
      <form onSubmit={submit}>
        <label>
          Password{" "}
          <input type="password" autoFocus autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>{" "}
        <button type="submit">Sign in</button>
        {error && <p role="alert">{error}</p>}
      </form>
    </main>
  );
}
