import { beforeAll, describe, expect, it } from "vitest";
import { baseUrl, login } from "./helpers.js";

let cookie: string;
beforeAll(async () => {
  cookie = await login();
});

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${baseUrl()}${path}`, {
    ...init,
    headers: { ...(init.body ? { "content-type": "application/json" } : {}), cookie, ...(init.headers as object) },
  });
const create = async (body: string, note_date = "2026-04-01") =>
  (await (await api("/api/notes", { method: "POST", body: JSON.stringify({ body, note_date }) })).json()) as {
    id: string;
    version: number;
  };
const del = (id: string) => api(`/api/notes/${id}`, { method: "DELETE" });
const restore = (id: string) => api(`/api/trash/${id}/restore`, { method: "POST" });
const purge = (id: string) => api(`/api/trash/${id}`, { method: "DELETE" });
const listIds = async (path: string) => ((await (await api(path)).json()) as { id: string }[]).map((n) => n.id);
const unknownId = "00000000-0000-4000-8000-000000000000";

describe("delete (move to Trash)", () => {
  it("soft-deletes: leaves the day list, appears in the trash list, stays readable", async () => {
    const n = await create("# Doomed");
    const res = await del(n.id);
    expect(res.status).toBe(200);
    expect((await res.json()).deleted_at).toEqual(expect.any(String));
    expect(await listIds("/api/notes")).not.toContain(n.id);
    const trash = (await (await api("/api/trash")).json()) as { id: string; title: string; note_date: string; deleted_at: string }[];
    expect(trash.find((t) => t.id === n.id)).toMatchObject({ title: "Doomed", note_date: "2026-04-01" });
    expect((await (await api(`/api/notes/${n.id}`)).json()).deleted_at).toEqual(expect.any(String));
  });

  it("is idempotent, 404s for unknown ids and requires a session", async () => {
    const n = await create("x");
    const first = await (await del(n.id)).json();
    const second = await (await del(n.id)).json();
    expect(second.deleted_at).toBe(first.deleted_at);
    expect((await del(unknownId)).status).toBe(404);
    expect((await del("nope")).status).toBe(404);
    expect((await fetch(`${baseUrl()}/api/notes/${n.id}`, { method: "DELETE" })).status).toBe(401);
    expect((await fetch(`${baseUrl()}/api/trash`)).status).toBe(401);
  });

  it("lists the most recently trashed first", async () => {
    const a = await create("a");
    const b = await create("b");
    await del(a.id);
    await del(b.id);
    const ids = await listIds("/api/trash");
    expect(ids.indexOf(b.id)).toBeLessThan(ids.indexOf(a.id));
  });
});

describe("restore", () => {
  it("returns the Note to its Note Date in the day list", async () => {
    const n = await create("# Back", "2026-01-15");
    await del(n.id);
    const res = await restore(n.id);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: n.id, note_date: "2026-01-15", deleted_at: null });
    expect(await listIds("/api/trash")).not.toContain(n.id);
    const list = (await (await api("/api/notes")).json()) as { id: string; note_date: string }[];
    expect(list.find((x) => x.id === n.id)?.note_date).toBe("2026-01-15");
  });

  it("404s for unknown ids and is a no-op for a Note that is not trashed", async () => {
    expect((await restore(unknownId)).status).toBe(404);
    const n = await create("live");
    const res = await restore(n.id);
    expect(res.status).toBe(200);
    expect((await res.json()).deleted_at).toBeNull();
  });
});

describe("editing a trashed Note", () => {
  it("rejects PATCH with 409 'trashed' and leaves it untouched", async () => {
    const n = await create("before");
    const trashed = await (await del(n.id)).json();
    const res = await api(`/api/notes/${n.id}`, {
      method: "PATCH",
      body: JSON.stringify({ body: "after", version: trashed.version }),
    });
    expect(res.status).toBe(409);
    const out = await res.json();
    expect(out.error).toBe("trashed");
    expect(out.note.body).toBe("before");
    expect((await (await api(`/api/notes/${n.id}`)).json()).body).toBe("before");
  });

  it("can be edited again once restored", async () => {
    const n = await create("before");
    await del(n.id);
    const restored = await (await restore(n.id)).json();
    const res = await api(`/api/notes/${n.id}`, {
      method: "PATCH",
      body: JSON.stringify({ body: "after", version: restored.version }),
    });
    expect(res.status).toBe(200);
  });
});

describe("purge", () => {
  it("permanently removes a trashed Note", async () => {
    const n = await create("gone");
    await del(n.id);
    expect((await purge(n.id)).status).toBe(204);
    expect(await listIds("/api/trash")).not.toContain(n.id);
    expect((await api(`/api/notes/${n.id}`)).status).toBe(404);
    expect((await purge(n.id)).status).toBe(404);
  });

  it("refuses to purge a Note that is not in Trash", async () => {
    const n = await create("live");
    expect((await purge(n.id)).status).toBe(404);
    expect(await listIds("/api/notes")).toContain(n.id);
  });

  it("empty-trash purges every trashed Note and leaves live ones", async () => {
    const live = await create("live");
    const a = await create("a");
    const b = await create("b");
    await del(a.id);
    await del(b.id);
    const res = await api("/api/trash", { method: "DELETE" });
    expect(res.status).toBe(200);
    expect((await res.json()).purged).toBeGreaterThanOrEqual(2);
    expect(await listIds("/api/trash")).toEqual([]);
    expect(await listIds("/api/notes")).toContain(live.id);
  });

  it("never purges automatically: old trashed Notes are still there", async () => {
    const n = await create("ancient");
    await del(n.id);
    expect(await listIds("/api/trash")).toContain(n.id);
  });
});
