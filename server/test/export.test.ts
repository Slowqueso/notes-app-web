import { unzipSync, strFromU8 } from "fflate";
import { beforeAll, describe, expect, it } from "vitest";
import { baseUrl, login } from "./helpers.js";

let cookie: string;
beforeAll(async () => {
  cookie = await login();
});

const api = (path: string, init: RequestInit = {}) =>
  fetch(`${baseUrl()}${path}`, {
    ...init,
    headers: { ...(init.body ? { "content-type": "application/json" } : {}), cookie },
  });
const create = async (body: string, note_date: string) =>
  (await (await api("/api/notes", { method: "POST", body: JSON.stringify({ body, note_date }) })).json()) as {
    id: string;
    created_at: string;
    updated_at: string;
  };
const exportZip = async () => {
  const res = await api("/api/export");
  expect(res.status).toBe(200);
  return { res, files: unzipSync(new Uint8Array(await res.arrayBuffer())) };
};

describe("GET /api/export", () => {
  it("requires a session", async () => {
    expect((await fetch(`${baseUrl()}/api/export`)).status).toBe(401);
  });

  it("returns a zip attachment", async () => {
    const { res } = await exportZip();
    expect(res.headers.get("content-type")).toBe("application/zip");
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="notes-export-\d{4}-\d{2}-\d{2}\.zip"$/);
  });

  it("writes one .md per Note in a folder per Note Date with frontmatter and unchanged body", async () => {
    const body = "# Export: me/you?\n\nline  with trailing spaces  \n\n- [ ] item\n";
    const a = await create(body, "2031-02-03");
    const b = await create("# Same title", "2031-02-03");
    const c = await create("# Same title", "2031-02-04");
    const { files } = await exportZip();

    const pathOf = (id: string) => Object.keys(files).find((p) => p.includes(id.slice(0, 8)))!;
    const pa = pathOf(a.id);
    expect(pa).toMatch(/^2031-02-03\/[^/]+\.md$/);
    expect(pa).not.toMatch(/[?:*"<>|\\]/);
    expect(pathOf(b.id)).toMatch(/^2031-02-03\//);
    expect(pathOf(c.id)).toMatch(/^2031-02-04\//);
    expect(new Set([pathOf(a.id), pathOf(b.id), pathOf(c.id)]).size).toBe(3);

    expect(strFromU8(files[pa]!)).toBe(
      `---\nnote_date: 2031-02-03\ncreated_at: ${a.created_at}\nupdated_at: ${a.updated_at}\n---\n${body}`,
    );
  });

  it("excludes trashed Notes", async () => {
    const n = await create("# Trashed export", "2031-05-05");
    await api(`/api/notes/${n.id}`, { method: "DELETE" });
    const { files } = await exportZip();
    expect(Object.keys(files).some((p) => p.includes(n.id.slice(0, 8)))).toBe(false);
  });
});
