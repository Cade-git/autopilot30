import { useId } from "react";
import type { InputHTMLAttributes } from "react";

export function TextField({ label, hint, ...input }: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      <input
        id={id} aria-describedby={hint ? `${id}-hint` : undefined} required
        className="h-[52px] w-full rounded-control border border-line bg-surface px-4 text-base text-ink outline-none transition-[border-color,box-shadow] duration-fast placeholder:text-muted focus:border-accent focus:shadow-[0_0_0_3px_rgb(var(--accent)/0.22)]" {...input}
      />
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">{hint}</p>}
    </div>
  );
}
