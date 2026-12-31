/** A whole row that works as one on/off switch. */
export function SwitchRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left font-medium leading-5">
      {label}
      <span className="switch" aria-hidden />
    </button>
  );
}
