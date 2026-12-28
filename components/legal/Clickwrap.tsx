"use client";

import Link from "next/link";
import { useId } from "react";

/** 44px hit area without stretching the wrapped agreement lines. */
const legalLink =
  "relative z-10 -my-3 inline-flex min-h-11 min-w-11 items-center whitespace-nowrap px-0.5 align-middle font-semibold leading-none text-link underline underline-offset-2";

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
    <label htmlFor={id} className="flex min-h-11 cursor-pointer items-start gap-3 text-left text-sm leading-5 text-ink">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-5 shrink-0 accent-[rgb(var(--action))]"
      />
      <span className="min-w-0 leading-5">
        I am 18 to 80 years old and agree to the{" "}
        <span className="whitespace-nowrap">
          <Link href="/terms" target="_blank" rel="noopener noreferrer" className={legalLink} onClick={(e) => e.stopPropagation()}>
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/privacy" target="_blank" rel="noopener noreferrer" className={legalLink} onClick={(e) => e.stopPropagation()}>
            Privacy Policy
          </Link>
        </span>
        , and understand EasyLean is general wellness guidance—not medical advice—and individual weight-loss results are not guaranteed.
      </span>
    </label>
  );
}
