import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TrashList } from "./Trash";

const noop = () => {};
const render = (notes: { id: string; title: string; note_date: string; deleted_at: string }[]) =>
  renderToString(<TrashList notes={notes} onRestore={noop} onPurge={noop} onEmpty={noop} />);

describe("TrashList", () => {
  it("lists trashed Notes with their Note Date, restore and purge actions, and an empty-trash action", () => {
    const html = render([
      { id: "a", title: "Groceries", note_date: "2026-03-05", deleted_at: "2026-03-06T10:00:00.000Z" },
    ]);
    expect(html).toContain("Groceries");
    expect(html).toContain("2026-03-05");
    expect(html).toContain("Restore");
    expect(html).toContain("Delete forever");
    expect(html).toContain("Empty trash");
  });

  it("shows a message and no empty-trash action when Trash is empty", () => {
    const html = render([]);
    expect(html).toContain("Trash is empty");
    expect(html).not.toContain("Empty trash");
  });
});
