/** Date input for a Note's Note Date (plain YYYY-MM-DD). Ignores the empty value a cleared input emits. */
export function NoteDateControl({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  return (
    <input
      type="date"
      aria-label="Note date"
      value={value}
      onChange={(e) => e.target.value && onChange(e.target.value)}
    />
  );
}
