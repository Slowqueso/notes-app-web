import { beforeAll, describe, expect, it } from "vitest";
import { baseUrl, login, postJson } from "./helpers.js";

let cookie: string;
beforeAll(async () => {
  cookie = await login();
});

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${baseUrl()}${path}`, {
    ...init,
    headers: { "content-type": "application/json", cookie, ...(init.headers as object) },
  });
const create = (body: unknown) => api("/api/notes", { method: "POST", body: JSON.stringify(body) });
const patch = (id: string, body: unknown) =>
  api(`/api/notes/${id}`, { method: "PATCH", body: JSON.stringify(body) });

describe("create note", () => {
  it("creates a note with a plain YYYY-MM-DD note_date, version 1 and a derived title", async () => {
    const res = await create({ body: "# Groceries\n\n- milk", note_date: "2026-03-05" });
    expect(res.status).toBe(201);
    const note = await res.json();
    expect(note).toMatchObject({
      title: "Groceries",
      body: "# Groceries\n\n- milk",
      note_date: "2026-03-05",
      version: 1,
      deleted_at: null,
    });
    expect(note.id).toEqual(expect.any(String));
    expect(new Date(note.created_at).toISOString()).toBe(note.created_at);
    expect(note.updated_at).toBe(note.created_at);
  });

  it("requires a session", async () => {
    const res = await postJson(`${baseUrl()}/api/notes`, { body: "x", note_date: "2026-03-05" });
    expect(res.status).toBe(401);
  });

  it("refuses an empty first edit so no blank Note is ever created", async () => {
    for (const body of ["", "  \n "]) {
      expect((await create({ body, note_date: "2026-03-05" })).status).toBe(400);
    }
  });

  it("rejects an invalid note_date", async () => {
    for (const note_date of [undefined, "2026-02-30", "03/05/2026", "2026-03-05T10:00:00Z"]) {
      expect((await create({ body: "hi", note_date })).status).toBe(400);
    }
  });
});

describe("title derivation", () => {
  const titleOf = async (body: string) => (await (await create({ body, note_date: "2026-03-05" })).json()).title;
  it("uses the first heading text", async () => {
    expect(await titleOf("intro\n\n## Second heading ##\n")).toBe("Second heading");
    expect(await titleOf("\n\n### Deep heading\nmore")).toBe("Deep heading");
  });
  it("falls back to the first non-blank line", async () => {
    expect(await titleOf("\n\n  Just a line  \nsecond")).toBe("Just a line");
  });
});

describe("get and update note", () => {
  it("reads a note back and 404s for unknown or malformed ids", async () => {
    const created = await (await create({ body: "hello", note_date: "2026-03-05" })).json();
    const got = await api(`/api/notes/${created.id}`);
    expect(got.status).toBe(200);
    expect(await got.json()).toEqual(created);
    expect((await api("/api/notes/00000000-0000-0000-0000-000000000000")).status).toBe(404);
    expect((await api("/api/notes/not-a-uuid")).status).toBe(404);
  });

  it("updates the body, re-derives the title, bumps version and updated_at", async () => {
    const created = await (await create({ body: "old", note_date: "2026-03-05" })).json();
    const res = await patch(created.id, { body: "# New title\ntext", version: 1 });
    expect(res.status).toBe(200);
    const note = await res.json();
    expect(note).toMatchObject({ title: "New title", body: "# New title\ntext", version: 2, note_date: "2026-03-05" });
    expect(note.created_at).toBe(created.created_at);
    expect(Date.parse(note.updated_at)).toBeGreaterThanOrEqual(Date.parse(created.updated_at));
  });

  it("increments version on every save", async () => {
    const created = await (await create({ body: "a", note_date: "2026-03-05" })).json();
    let version = created.version;
    for (const body of ["b", "c", "d"]) {
      const note = await (await patch(created.id, { body, version })).json();
      expect(note.version).toBe(version + 1);
      version = note.version;
    }
  });

  it("keeps a note whose body is blanked out", async () => {
    const created = await (await create({ body: "something", note_date: "2026-03-05" })).json();
    const res = await patch(created.id, { body: "", version: 1 });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ body: "", title: "Untitled", version: 2 });
    expect((await api(`/api/notes/${created.id}`)).status).toBe(200);
  });

  it("can move the note to another note_date", async () => {
    const created = await (await create({ body: "x", note_date: "2026-03-05" })).json();
    const note = await (await patch(created.id, { note_date: "2026-01-31", version: 1 })).json();
    expect(note).toMatchObject({ note_date: "2026-01-31", body: "x", version: 2 });
  });

  it("keeps a changed note_date a plain date on re-read and regroups it in the list", async () => {
    const created = await (await create({ body: "# Movable", note_date: "2091-05-05" })).json();
    const moved = await (await patch(created.id, { note_date: "2091-05-01", version: 1 })).json();
    expect(moved.note_date).toBe("2091-05-01");
    expect((await (await api(`/api/notes/${created.id}`)).json()).note_date).toBe("2091-05-01");
    const list = (await (await api("/api/notes")).json()) as { id: string; note_date: string }[];
    expect(list.find((n) => n.id === created.id)?.note_date).toBe("2091-05-01");
  });

  it("rejects an invalid note_date without changing the note or its version", async () => {
    const created = await (await create({ body: "x", note_date: "2026-03-05" })).json();
    for (const note_date of ["2026-13-01", "2026-3-5", "2026-03-05T00:00:00Z", 20260305, null]) {
      expect((await patch(created.id, { note_date, version: 1 })).status).toBe(400);
    }
    expect(await (await api(`/api/notes/${created.id}`)).json()).toMatchObject({ note_date: "2026-03-05", version: 1 });
  });

  it("rejects a stale version with 409 and the current note, leaving it untouched", async () => {
    const created = await (await create({ body: "v1", note_date: "2026-03-05" })).json();
    await patch(created.id, { body: "v2", version: 1 });
    const res = await patch(created.id, { body: "stale", version: 1 });
    expect(res.status).toBe(409);
    const payload = await res.json();
    expect(payload.error).toBe("conflict");
    expect(payload.note).toMatchObject({ body: "v2", version: 2 });
    expect((await (await api(`/api/notes/${created.id}`)).json()).body).toBe("v2");
  });

  it("requires a version and validates the patch", async () => {
    const created = await (await create({ body: "x", note_date: "2026-03-05" })).json();
    expect((await patch(created.id, { body: "y" })).status).toBe(400);
    expect((await patch(created.id, { version: 1 })).status).toBe(400);
    expect((await patch(created.id, { body: 5, version: 1 })).status).toBe(400);
    expect((await patch(created.id, { note_date: "nope", version: 1 })).status).toBe(400);
    expect((await patch("00000000-0000-0000-0000-000000000000", { body: "y", version: 1 })).status).toBe(404);
  });
});

describe("schema", () => {
  it("has a generated tsvector column with a GIN index for search", async () => {
    const pg = (await import("pg")).default;
    const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
    try {
      const col = await pool.query(
        "SELECT is_generated FROM information_schema.columns WHERE table_name='notes' AND column_name='search'",
      );
      expect(col.rows[0].is_generated).toBe("ALWAYS");
      const idx = await pool.query("SELECT indexdef FROM pg_indexes WHERE tablename='notes'");
      expect(idx.rows.some((r) => /USING gin/i.test(r.indexdef))).toBe(true);
    } finally {
      await pool.end();
    }
  });
});

describe("list notes", () => {
  // Far-future dates keep these assertions independent of other tests sharing the database.
  const mine = (list: { id: string; note_date: string }[]) => list.filter((n) => n.note_date.startsWith("2090-"));
  const list = async () => {
    const res = await api("/api/notes");
    expect(res.status).toBe(200);
    return res.json();
  };

  it("requires a session", async () => {
    expect((await fetch(`${baseUrl()}/api/notes`)).status).toBe(401);
  });

  it("orders newest day first, then newest Note first within a day, and allows many Notes per day", async () => {
    const a = await (await create({ body: "# A older day", note_date: "2090-01-01" })).json();
    const b = await (await create({ body: "# B newer day first", note_date: "2090-01-02" })).json();
    const c = await (await create({ body: "# C newer day second", note_date: "2090-01-02" })).json();
    const d = await (await create({ body: "# D newer day third", note_date: "2090-01-02" })).json();
    const got = mine(await list());
    expect(got.map((n: { id: string }) => n.id)).toEqual([d.id, c.id, b.id, a.id]);
    expect(got[0]).toEqual({ id: d.id, title: "D newer day third", note_date: "2090-01-02" });
  });

  it("omits trashed Notes", async () => {
    const keep = await (await create({ body: "keep", note_date: "2090-02-01" })).json();
    const gone = await (await create({ body: "gone", note_date: "2090-02-01" })).json();
    const { default: pg } = await import("pg");
    const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
    await pool.query("UPDATE notes SET deleted_at = now() WHERE id = $1", [gone.id]);
    await pool.end();
    const ids = (await list()).map((n: { id: string }) => n.id);
    expect(ids).toContain(keep.id);
    expect(ids).not.toContain(gone.id);
  });
});
