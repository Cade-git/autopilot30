import { useId } from "react";

interface Props {
  label: string;
  unit?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  error?: string | null;
  placeholder?: string;
}

export function NumberField({ label, unit, value, onChange, onBlur, error, placeholder }: Props) {
  const id = useId();
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      <div className="relative">
        <input
          id={id}
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ""))}
          onBlur={onBlur}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className="h-[52px] w-full rounded-control border border-line bg-surface pl-4 pr-16 text-base tabular-nums outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-detail focus:border-accent focus:shadow-[0_0_0_3px_rgb(var(--accent)/0.22)]"
        />
        {unit && <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-[14px] text-muted">{unit}</span>}
      </div>
      {error && <p id={`${id}-error`} className="mt-1.5 text-sm text-streak-dark">{error}</p>}
    </div>
  );
}
