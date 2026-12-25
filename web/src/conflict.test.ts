import { describe, expect, it } from "vitest";
import { parseSaveConflict, resolveConflict } from "./conflict";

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

describe("parseSaveConflict", () => {
  const note = { id: "n1", body: "theirs", title: "theirs", version: 7 };

  it("treats 409 'trashed' distinctly from a version conflict", () => {
    expect(parseSaveConflict({ error: "trashed", note })).toEqual({ kind: "trashed", note });
    expect(parseSaveConflict({ error: "conflict", note })).toEqual({ kind: "conflict", note });
  });

  it("defaults to a version conflict for unknown 409 bodies", () => {
    expect(parseSaveConflict({ note })).toEqual({ kind: "conflict", note });
  });
});
