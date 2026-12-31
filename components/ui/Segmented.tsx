"use client";

import { moveRadioFocus } from "./SlidingPills";
import { useSlidingPill } from "./useSlidingPill";

interface Props<T extends string> {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  disabled?: readonly T[];
}

/** Two or more choices in one track, with a glass highlight that slides to the chosen one. */
export function Segmented<T extends string>({ label, options, value, onChange, className = "", disabled = [] }: Props<T>) {
  const track = useSlidingPill<HTMLDivElement>("[aria-checked=true]", value);
  return (
    <div ref={track} role="radiogroup" aria-label={label} onKeyDown={moveRadioFocus} className={`relative flex rounded-full bg-inset p-1 shadow-[inset_0_1px_3px_rgba(29,29,31,0.08)] ${className}`}>
      <span className="sled sled-white" aria-hidden />
      {options.map(([id, text]) => {
        const blocked = disabled.includes(id);
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={value === id}
            aria-disabled={blocked}
            disabled={blocked}
            onClick={() => {
              if (!blocked) onChange(id);
            }}
            className={`relative min-h-11 flex-1 rounded-full px-1 text-sm font-semibold transition-colors duration-200 ${value === id ? "text-ink" : "text-muted"} ${blocked ? "cursor-not-allowed opacity-50" : ""}`}
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}
