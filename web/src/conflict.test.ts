import { describe, expect, it } from "vitest";
import { resolveConflict } from "./conflict";

const latest = { id: "n1", body: "theirs", title: "theirs", version: 7 };

describe("resolveConflict", () => {
  it("reload discards local text and adopts the latest note", () => {
    expect(resolveConflict("reload", latest, "mine")).toEqual({
      body: "theirs",
      savedBody: "theirs",
      version: 7,
      saveAfter: false,
    });
  });

  it("keep-mine keeps local text, rebases onto the latest version and asks for a save", () => {
    expect(resolveConflict("keep-mine", latest, "mine")).toEqual({
      body: "mine",
      savedBody: "theirs",
      version: 7,
      saveAfter: true,
    });
  });
});
