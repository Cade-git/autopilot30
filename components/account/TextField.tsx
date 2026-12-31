import { CircleAlert } from "lucide-react";
import { useId } from "react";
import type { InputHTMLAttributes } from "react";

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  /** The hint is what is wrong right now (a password that is too short): the same words, in the error style, with a mark. */
  hintIsProblem?: boolean;
}

export function TextField({ label, hint, hintIsProblem = false, ...input }: Props) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      <input
        id={id} aria-describedby={hint ? `${id}-hint` : undefined} aria-invalid={hintIsProblem || undefined} required
        className="h-[52px] w-full rounded-control border border-line bg-surface px-4 text-base text-ink outline-none transition-[border-color,box-shadow] duration-fast placeholder:text-muted focus:border-accent focus:shadow-[0_0_0_3px_rgb(var(--accent)/0.22)]" {...input}
      />
      {hint && (
        <p id={`${id}-hint`} role={hintIsProblem ? "alert" : undefined} className={`mt-1.5 text-sm leading-5 ${hintIsProblem ? "flex items-start gap-1.5 text-streak-dark" : "text-muted"}`}>
          {hintIsProblem && <CircleAlert size={18} strokeWidth={1.75} className="mt-px shrink-0" aria-hidden />}
          {hint}
        </p>
      )}
    </div>
  );
}
