import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MarkdownPreview } from "./MarkdownPreview";

const render = (md: string) => renderToString(<MarkdownPreview source={md} />);

describe("MarkdownPreview", () => {
  it("renders tables", () => {
    const html = render("| a | b |\n|---|---|\n| 1 | 2 |");
    expect(html).toContain("<table>");
    expect(html).toContain("<td>1</td>");
  });

  it("renders task lists as checkboxes", () => {
    const html = render("- [x] done\n- [ ] todo");
    expect(html).toContain('type="checkbox"');
    expect(html).toContain("done");
  });

  it("highlights fenced code", () => {
    const html = render("```js\nconst x = 1;\n```");
    expect(html).toContain("hljs-keyword");
  });

  it("does not render raw HTML or scripts", () => {
    const html = render('hello <script>alert(1)</script> <img src=x onerror="alert(1)"> <b>bold</b>');
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("onerror=\"");
    expect(html).not.toContain("<b>");
  });
});
