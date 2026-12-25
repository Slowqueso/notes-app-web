export function TrashedBanner({ onResolve }: { onResolve: (choice: "restore" | "new-note") => void }) {
  return (
    <div role="alert">
      <strong>This note was moved to Trash in another tab.</strong> Autosave is stopped.{" "}
      <button onClick={() => onResolve("restore")}>Restore note (keep my text)</button>{" "}
      <button onClick={() => onResolve("new-note")}>Save my text as a new note</button>
    </div>
  );
}
