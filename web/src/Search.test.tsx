import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SearchResults, snippetParts } from "./Search";

describe("snippetParts", () => {
  it("splits <mark> runs from text and decodes the escaped entities", () => {
    expect(snippetParts("a &lt;b&gt; &amp; <mark>hit</mark> &quot;x&quot; &#39;y&#39;")).toEqual([
      { text: "a <b> & ", mark: false },
      { text: "hit", mark: true },
      { text: ' "x" \'y\'', mark: false },
    ]);
  });
});

describe("SearchResults", () => {
  const hit = { id: "n1", title: "Zoo", note_date: "2026-05-02", snippet: "saw <mark>quokka</mark> &lt;script&gt;" };

  it("shows title, Note Date and a highlighted snippet, without injecting HTML", () => {
    const html = renderToString(<SearchResults hits={[hit]} onSelect={() => {}} />);
    expect(html).toContain("Zoo");
    expect(html).toContain("2026-05-02");
    expect(html).toContain("<mark>quokka</mark>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
  });

  it("says when nothing matches", () => {
    expect(renderToString(<SearchResults hits={[]} onSelect={() => {}} />)).toContain("No matches");
  });
});
