import { CircleAlert } from "lucide-react";
import { useId, type ReactNode } from "react";

interface Props {
  label: string;
  unit?: string;
  /** Asked for as a whole number, so phones show the plain number keys. */
  whole?: boolean;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  error?: string | null;
  /** The id of a message drawn elsewhere, for boxes that share one. Given only while there is something wrong. */
  errorId?: string;
  placeholder?: string;
  /** Reads the unit with the label ("Height ft", "Inches in"), for a pair of boxes that share one measurement. */
  unitInName?: boolean;
  /** From a tablet up this box shares a row, and the row shows the message on one full line of its own. The line here is the phone's. */
  rowError?: boolean;
}

/** What is wrong with an answer. The mark says it is a problem, so colour is not the only sign. */
export function FieldError({ id, className = "mt-1.5 flex", children }: { id?: string; className?: string; children: ReactNode }) {
  return (
    <p id={id} className={`items-start gap-1.5 text-sm leading-5 text-streak-dark ${className}`}>
      <CircleAlert size={18} strokeWidth={1.75} className="mt-px shrink-0" aria-hidden />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

export function NumberField({ label, unit, whole = false, value, onChange, onBlur, error, errorId, placeholder, unitInName = false, rowError = false }: Props) {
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
          aria-invalid={!!error || !!errorId}
          aria-describedby={error ? `${id}-error` : errorId}
          className="h-[52px] w-full rounded-control border border-line bg-surface pl-4 pr-16 text-base tabular-nums placeholder:text-muted"
        />
        {unit && <span id={`${id}-unit`} className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm text-muted">{unit}</span>}
      </div>
      {error && <FieldError id={`${id}-error`} className={rowError ? "mt-1.5 flex md:hidden" : undefined}>{error}</FieldError>}
    </div>
  );
}
