import type { FastifyInstance, FastifyReply } from "fastify";
import pg from "pg";

// Note Dates are plain calendar dates: hand back 'YYYY-MM-DD' instead of a JS Date (OID 1082 = date).
pg.types.setTypeParser(1082, (v) => v);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidNoteDate(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Text of the first markdown heading, else the first non-blank line, else "Untitled". */
export function deriveTitle(body: string): string {
  const lines = body.split(/\r?\n/);
  const clean = (l: string) => l.trim().replace(/^#{1,6}\s+/, "").replace(/\s+#+$/, "").trim();
  for (const l of lines) {
    if (/^\s{0,3}#{1,6}\s+\S/.test(l) && clean(l)) return clean(l);
  }
  const first = lines.find((l) => l.trim() !== "");
  return first ? first.trim() : "Untitled";
}

type Row = {
  id: string;
  body: string;
  note_date: string;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
  version: number;
};

const COLUMNS = "id, body, note_date, created_at, updated_at, deleted_at, version";

export function toNote(r: Row) {
  return {
    id: r.id,
    title: deriveTitle(r.body),
    body: r.body,
    note_date: r.note_date,
    created_at: r.created_at.toISOString(),
    updated_at: r.updated_at.toISOString(),
    deleted_at: r.deleted_at ? r.deleted_at.toISOString() : null,
    version: r.version,
  };
}

const escapeHtml = (t: string) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&#39;");

const bad = (reply: FastifyReply, error: string) => reply.code(400).send({ error });

export function registerNotes(app: FastifyInstance, pool: pg.Pool) {
  app.post("/api/notes", async (req, reply) => {
    const { body, note_date } = (req.body ?? {}) as { body?: unknown; note_date?: unknown };
    if (typeof body !== "string") return bad(reply, "body must be a string");
    // A Note is only created on its first non-empty edit.
    if (body.trim() === "") return bad(reply, "body must not be empty");
    if (!isValidNoteDate(note_date)) return bad(reply, "note_date must be YYYY-MM-DD");
    const { rows } = await pool.query<Row>(
      `INSERT INTO notes (body, note_date) VALUES ($1, $2) RETURNING ${COLUMNS}`,
      [body, note_date],
    );
    return reply.code(201).send(toNote(rows[0]!));
  });

  // Sidebar list: non-trashed Notes, newest day first, newest Note first within a day.
  app.get("/api/notes", async () => {
    const { rows } = await pool.query<Pick<Row, "id" | "body" | "note_date">>(
      `SELECT id, body, note_date FROM notes
        WHERE deleted_at IS NULL
        ORDER BY note_date DESC, created_at DESC, id DESC`,
    );
    return rows.map((r) => ({ id: r.id, title: deriveTitle(r.body), note_date: r.note_date }));
  });

  app.get("/api/notes/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return reply.code(404).send({ error: "not found" });
    const { rows } = await pool.query<Row>(`SELECT ${COLUMNS} FROM notes WHERE id = $1`, [id]);
    if (!rows[0]) return reply.code(404).send({ error: "not found" });
    return toNote(rows[0]);
  });

  // Partial update with optimistic concurrency (ADR-0003): `version` is the version the client last saw.
  app.patch("/api/notes/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const { body, note_date, version } = (req.body ?? {}) as {
      body?: unknown;
      note_date?: unknown;
      version?: unknown;
    };
    if (!Number.isInteger(version)) return bad(reply, "version is required");
    if (body === undefined && note_date === undefined) return bad(reply, "nothing to update");
    if (body !== undefined && typeof body !== "string") return bad(reply, "body must be a string");
    if (note_date !== undefined && !isValidNoteDate(note_date)) return bad(reply, "note_date must be YYYY-MM-DD");
    if (!UUID_RE.test(id)) return reply.code(404).send({ error: "not found" });

    const { rows } = await pool.query<Row>(
      `UPDATE notes
          SET body = COALESCE($2, body),
              note_date = COALESCE($3::date, note_date),
              version = version + 1,
              updated_at = now()
        WHERE id = $1 AND version = $4 AND deleted_at IS NULL
        RETURNING ${COLUMNS}`,
      [id, body ?? null, note_date ?? null, version],
    );
    if (rows[0]) return toNote(rows[0]);

    const current = await pool.query<Row>(`SELECT ${COLUMNS} FROM notes WHERE id = $1`, [id]);
    if (!current.rows[0]) return reply.code(404).send({ error: "not found" });
    // A trashed Note is read-only until restored.
    const error = current.rows[0].deleted_at ? "trashed" : "conflict";
    return reply.code(409).send({ error, note: toNote(current.rows[0]) });
  });

  // Delete = move to Trash (soft). Idempotent; bumps version so stale editors get a conflict.
  app.delete("/api/notes/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return reply.code(404).send({ error: "not found" });
    const { rows } = await pool.query<Row>(
      `UPDATE notes
          SET deleted_at = COALESCE(deleted_at, now()),
              version = CASE WHEN deleted_at IS NULL THEN version + 1 ELSE version END
        WHERE id = $1
        RETURNING ${COLUMNS}`,
      [id],
    );
    if (!rows[0]) return reply.code(404).send({ error: "not found" });
    return toNote(rows[0]);
  });

  // Trash: nothing is ever purged automatically; only the routes below remove rows.
  app.get("/api/trash", async () => {
    const { rows } = await pool.query<Pick<Row, "id" | "body" | "note_date" | "deleted_at">>(
      `SELECT id, body, note_date, deleted_at FROM notes
        WHERE deleted_at IS NOT NULL
        ORDER BY deleted_at DESC, id DESC`,
    );
    return rows.map((r) => ({
      id: r.id,
      title: deriveTitle(r.body),
      note_date: r.note_date,
      deleted_at: r.deleted_at!.toISOString(),
    }));
  });

  // Restore returns the Note to its Note Date. No-op (200) if it is not trashed.
  app.post("/api/trash/:id/restore", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return reply.code(404).send({ error: "not found" });
    const { rows } = await pool.query<Row>(
      `UPDATE notes
          SET deleted_at = NULL,
              version = CASE WHEN deleted_at IS NOT NULL THEN version + 1 ELSE version END
        WHERE id = $1
        RETURNING ${COLUMNS}`,
      [id],
    );
    if (!rows[0]) return reply.code(404).send({ error: "not found" });
    return toNote(rows[0]);
  });

  // Empty trash: permanently removes every trashed Note.
  app.delete("/api/trash", async () => {
    const { rowCount } = await pool.query(`DELETE FROM notes WHERE deleted_at IS NOT NULL`);
    return { purged: rowCount ?? 0 };
  });

  // Purge one trashed Note. Live Notes cannot be purged (404).
  app.delete("/api/trash/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!UUID_RE.test(id)) return reply.code(404).send({ error: "not found" });
    const { rowCount } = await pool.query(`DELETE FROM notes WHERE id = $1 AND deleted_at IS NOT NULL`, [id]);
    if (!rowCount) return reply.code(404).send({ error: "not found" });
    return reply.code(204).send();
  });

  // Full-text search over live Notes (generated `search` tsvector + GIN index).
  // Snippets are HTML-escaped with <mark>…</mark> as the only markup: ts_headline wraps matches in
  // control characters (stripped from the body first), which are escaped-around and swapped for <mark>.
  app.get("/api/search", async (req) => {
    const { q } = req.query as { q?: unknown };
    if (typeof q !== "string" || q.trim() === "") return [];
    const { rows } = await pool.query<{ id: string; body: string; note_date: string; headline: string }>(
      `WITH query AS (SELECT websearch_to_tsquery('english', $1) AS tsq)
       SELECT n.id, n.body, n.note_date,
              ts_headline('english', translate(n.body, E'\x01\x02', '  '), query.tsq,
                'StartSel=\x01, StopSel=\x02, MaxFragments=1, MaxWords=20, MinWords=8') AS headline
         FROM notes n, query
        WHERE n.deleted_at IS NULL AND n.search @@ query.tsq
        ORDER BY ts_rank(n.search, query.tsq) DESC, n.note_date DESC, n.created_at DESC, n.id DESC
        LIMIT 50`,
      [q],
    );
    return rows.map((r) => ({
      id: r.id,
      title: deriveTitle(r.body),
      note_date: r.note_date,
      snippet: escapeHtml(r.headline).replace(/\x01/g, "<mark>").replace(/\x02/g, "</mark>"),
    }));
  });
}
