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
const create = async (body: string, note_date = "2026-05-01") =>
  (await (await api("/api/notes", { method: "POST", body: JSON.stringify({ body, note_date }) })).json()) as { id: string };
type Hit = { id: string; title: string; note_date: string; snippet: string };
const search = async (q: string) => (await (await api(`/api/search?q=${encodeURIComponent(q)}`)).json()) as Hit[];

describe("GET /api/search", () => {
  it("requires a session", async () => {
    expect((await fetch(`${baseUrl()}/api/search?q=x`)).status).toBe(401);
  });

  it("returns title, Note Date and a snippet with the match in <mark>", async () => {
    const n = await create("# Quokka plans\n\nWe saw a zzqwuniqueterm at the zoo.", "2026-05-02");
    const hits = await search("zzqwuniqueterm");
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ id: n.id, title: "Quokka plans", note_date: "2026-05-02" });
    expect(hits[0]!.snippet).toContain("<mark>zzqwuniqueterm</mark>");
  });

  it("ranks by relevance, then Note Date newest first", async () => {
    const weak = await create("rankterm filler filler filler filler filler filler filler filler", "2026-06-10");
    const strong = await create("rankterm rankterm rankterm", "2026-06-01");
    const tieOld = await create("tiebreakword", "2026-06-02");
    const tieNew = await create("tiebreakword", "2026-06-20");
    expect((await search("rankterm")).map((h) => h.id)).toEqual([strong.id, weak.id]);
    expect((await search("tiebreakword")).map((h) => h.id)).toEqual([tieNew.id, tieOld.id]);
  });

  it("excludes trashed Notes and brings them back on restore", async () => {
    const n = await create("trashsearchterm here");
    expect((await search("trashsearchterm")).map((h) => h.id)).toEqual([n.id]);
    await api(`/api/notes/${n.id}`, { method: "DELETE" });
    expect(await search("trashsearchterm")).toEqual([]);
    await api(`/api/trash/${n.id}/restore`, { method: "POST" });
    expect((await search("trashsearchterm")).map((h) => h.id)).toEqual([n.id]);
  });

  it("returns [] for empty, whitespace and stopword-only queries", async () => {
    await create("anything");
    expect(await search("")).toEqual([]);
    expect(await search("   ")).toEqual([]);
    expect(await search("the")).toEqual([]);
    expect((await api("/api/search")).status).toBe(200);
  });

  it("tolerates special characters without erroring", async () => {
    for (const q of ['"unbalanced', "a & | ! ( )", "foo:*", "\\", "'; DROP TABLE notes; --", "<b>"]) {
      const res = await api(`/api/search?q=${encodeURIComponent(q)}`);
      expect(res.status, q).toBe(200);
    }
  });

  it("escapes HTML in snippets so only <mark> is markup", async () => {
    await create("htmlescapeterm a < b && c > d \"quoted\" <i>x</i> <script>alert(1)</script> done");
    const [hit] = await search("htmlescapeterm");
    expect(hit!.snippet).toContain("<mark>htmlescapeterm</mark>");
    expect(hit!.snippet).not.toMatch(/<(?!\/?mark>)/);
    expect(hit!.snippet).toContain("a &lt; b");
    expect(hit!.snippet).toContain("&amp;");
  });
});
