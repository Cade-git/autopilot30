import { useId } from "react";

interface Props {
  label: string;
  unit?: string;
  /** Asked for as a whole number, so phones show the plain number keys. */
  whole?: boolean;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  error?: string | null;
  placeholder?: string;
  /** Reads the unit with the label ("Height ft", "Inches in"), for a pair of boxes that share one measurement. */
  unitInName?: boolean;
}

export function NumberField({ label, unit, whole = false, value, onChange, onBlur, error, placeholder, unitInName = false }: Props) {
  const id = useId();
  return (
    <div className="min-w-0 flex-1">
      <label id={`${id}-label`} htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      <div className="relative">
        <input
          id={id}
          inputMode={whole ? "numeric" : "decimal"}
          enterKeyHint="done"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ""))}
          onBlur={onBlur}
          aria-labelledby={unitInName && unit ? `${id}-label ${id}-unit` : undefined}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className="h-[52px] w-full rounded-control border border-line bg-surface pl-4 pr-16 text-base tabular-nums placeholder:text-muted"
        />
        {unit && <span id={`${id}-unit`} className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm text-muted">{unit}</span>}
      </div>
      {error && <p id={`${id}-error`} className="mt-1.5 text-sm text-streak-dark">{error}</p>}
    </div>
  );
}
