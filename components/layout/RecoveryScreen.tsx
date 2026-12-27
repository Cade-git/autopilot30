"use client";

import Link from "next/link";
import { BrandMark } from "@/components/ui/BrandMark";
import { Button, buttonClass } from "@/components/ui/Button";
import { APP_NAME } from "@/lib/config";

interface Props {
  title: string;
  body: string;
  primaryLabel: string;
  onPrimary?: () => void;
  primaryHref?: string;
  showTodayLink?: boolean;
}

/** Warm, mobile-first recovery so a crash or missing page never looks unfinished. */
export function RecoveryScreen({ title, body, primaryLabel, onPrimary, primaryHref, showTodayLink = true }: Props) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(24px+env(safe-area-inset-top))] text-center">
      <div className="mb-5 flex items-center justify-center gap-2">
        <BrandMark className="size-9" />
        <p className="font-serif text-xl font-medium tracking-[-0.04em]">{APP_NAME}</p>
      </div>
      <h1 className="font-serif text-2xl font-medium tracking-[-0.04em]">{title}</h1>
      <p className="mb-6 mt-2 text-[15px] leading-relaxed text-muted">{body}</p>
      <div className="space-y-2">
        {onPrimary ? (
          <Button onClick={onPrimary}>{primaryLabel}</Button>
        ) : (
          <Link href={primaryHref ?? "/today"} className={buttonClass()}>
            {primaryLabel}
          </Link>
        )}
        {showTodayLink && (
          <Link href="/today" className={buttonClass("neutral")}>
            Back to Today
          </Link>
        )}
      </div>
    </main>
  );
}
