import { useEffect, useState } from "react";

type Health = { status: string; database: string };

export function App() {
  const [health, setHealth] = useState<Health | "error" | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then(setHealth)
      .catch(() => setHealth("error"));
  }, []);

  return (
    <main>
      <h1>Notes</h1>
      <p>
        Server:{" "}
        {health === null
          ? "checking…"
          : health === "error"
            ? "unreachable"
            : `${health.status}, database ${health.database}`}
      </p>
    </main>
  );
}
