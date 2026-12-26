"use client";

import Link from "next/link";
import { useId } from "react";

const legalLink =
  "relative z-10 inline-flex min-h-11 min-w-11 items-center whitespace-nowrap px-0.5 font-semibold leading-none text-link underline underline-offset-2";

/** Required agreement with Terms and Privacy opening in a new tab so the form stays put. */
export function Clickwrap({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex min-h-11 cursor-pointer items-start gap-3 text-left text-sm leading-snug text-ink">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-3 size-5 shrink-0 accent-[rgb(var(--action))]"
      />
      <span className="min-w-0">
        I agree to the{" "}
        <Link href="/terms" target="_blank" rel="noopener noreferrer" className={legalLink} onClick={(e) => e.stopPropagation()}>
          Terms of Service
        </Link>{" "}
        and{" "}
        <Link href="/privacy" target="_blank" rel="noopener noreferrer" className={legalLink} onClick={(e) => e.stopPropagation()}>
          Privacy Policy
        </Link>
        , and understand EasyLean is general wellness guidance—not medical advice—and individual weight-loss results are not guaranteed.
      </span>
    </label>
  );
}
