"use client";

import Link from "next/link";
import { useId } from "react";
import { CLICKWRAP_AGREEMENT } from "@/lib/clickwrap";

/** 44px hit area without stretching the wrapped agreement lines. */
const legalLink =
  "relative z-10 -my-3 inline-flex min-h-11 min-w-11 items-center whitespace-nowrap px-0.5 align-middle font-semibold leading-none text-link underline underline-offset-2";

const TERMS = "Terms of Service";
const PRIVACY = "Privacy Policy";
const termsAt = CLICKWRAP_AGREEMENT.indexOf(TERMS);
const privacyAt = CLICKWRAP_AGREEMENT.indexOf(PRIVACY);
const BEFORE_LINKS = CLICKWRAP_AGREEMENT.slice(0, termsAt);
const BETWEEN_LINKS = CLICKWRAP_AGREEMENT.slice(termsAt + TERMS.length, privacyAt);
const AFTER_LINKS = CLICKWRAP_AGREEMENT.slice(privacyAt + PRIVACY.length);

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
        className="mt-0.5 size-6 shrink-0 rounded-[7px] accent-[rgb(var(--action))]"
      />
      <span className="min-w-0 leading-5">
        {BEFORE_LINKS}
        <span className="whitespace-nowrap">
          <Link href="/terms" target="_blank" rel="noopener noreferrer" className={legalLink} onClick={(e) => e.stopPropagation()}>
            {TERMS}
          </Link>
          {BETWEEN_LINKS}
          <Link href="/privacy" target="_blank" rel="noopener noreferrer" className={legalLink} onClick={(e) => e.stopPropagation()}>
            {PRIVACY}
          </Link>
        </span>
        {AFTER_LINKS}
      </span>
    </label>
  );
}
