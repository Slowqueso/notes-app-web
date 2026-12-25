import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NoteDateControl } from "./NoteDateControl";

describe("NoteDateControl", () => {
  it("renders a labelled date input showing the plain Note Date", () => {
    const html = renderToString(<NoteDateControl value="2026-03-05" onChange={() => {}} />);
    expect(html).toContain('type="date"');
    expect(html).toContain('value="2026-03-05"');
    expect(html).toContain('aria-label="Note date"');
  });
});
