/** A whole row that works as one on/off switch. */
export function SwitchRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex min-h-12 w-full max-w-md items-center justify-between gap-3 text-left font-medium">
      {label}
      <span className="switch" aria-hidden />
    </button>
  );
}
