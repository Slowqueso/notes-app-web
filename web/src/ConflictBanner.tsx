import type { ConflictChoice } from "./conflict";

export function ConflictBanner({ onResolve }: { onResolve: (choice: ConflictChoice) => void }) {
  return (
    <div role="alert">
      <strong>This note changed elsewhere.</strong> Autosave is paused.{" "}
      <button onClick={() => onResolve("reload")}>Reload latest (discard my edits)</button>{" "}
      <button onClick={() => onResolve("keep-mine")}>Keep my copy (overwrite)</button>
    </div>
  );
}
