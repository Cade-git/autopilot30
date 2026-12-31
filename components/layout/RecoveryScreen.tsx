"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { useSignedIn } from "@/components/site/SignedIn";
import { BrandMark } from "@/components/ui/BrandMark";
import { Button, buttonClass } from "@/components/ui/Button";
import { APP_NAME } from "@/lib/config";

interface Props {
  title: string;
  body: string;
  primaryLabel: string;
  onPrimary?: () => void;
  primaryHref?: string;
  /** "signedIn": only for somebody who has a plan to go back to. */
  showTodayLink?: boolean | "signedIn";
}

/** Who gets the button "Back to Today". */
export const offersToday = (showTodayLink: boolean | "signedIn", signedIn: boolean) => (showTodayLink === "signedIn" ? signedIn : showTodayLink);

/**
 * Which button comes first when the main one is a plain link. Somebody signed in who lands on a missing page
 * wants their plan back, so Today leads and the main link follows it; everybody else gets the main link alone or first.
 */
export const todayLeads = (showTodayLink: boolean | "signedIn", signedIn: boolean, primaryIsLink: boolean) =>
  primaryIsLink && showTodayLink === "signedIn" && signedIn;

/** How long "Try again" stays dimmed after a tap. */
export const RETRY_SHOWN_MS = 600;
/**
 * When "Try again" was last tapped. A retry that fails again draws this whole screen anew, so the answer to the tap
 * is remembered out here, where a new screen can read it.
 */
let triedAt = 0;
/** What is left of the dimmed time for a screen drawn at `now`. 0: the button is ready. */
export const retryShownLeft = (tapped: number, now: number) => (tapped > 0 && now >= tapped ? Math.max(0, RETRY_SHOWN_MS - (now - tapped)) : 0);

/** Warm, mobile-first recovery so a crash or missing page never looks unfinished. */
export function RecoveryScreen({ title, body, primaryLabel, onPrimary, primaryHref, showTodayLink = true }: Props) {
  const signedIn = useSignedIn();
  // A retry that fails again lands on this same screen, drawn anew. The button still shows it took the tap.
  const [trying, setTrying] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    const left = retryShownLeft(triedAt, Date.now());
    if (left > 0) {
      setTrying(true);
      timer.current = window.setTimeout(() => setTrying(false), left);
    }
    return () => window.clearTimeout(timer.current);
  }, []);
  const today = offersToday(showTodayLink, signedIn);
  const todayFirst = todayLeads(showTodayLink, signedIn, !onPrimary);
  const todayLink = today && (
    <Link href="/today" className={buttonClass(todayFirst ? "primary" : "neutral")}>
      Back to Today
    </Link>
  );
  return (
    // Beside the desktop rail, when the app's tabs are on screen, the block sits in the middle of what is left.
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(24px+env(safe-area-inset-top))] text-center lg:[body:has([data-bottom-nav])_&]:translate-x-[120px]">
      <Link href="/" className="mx-auto mb-5 flex min-h-11 items-center justify-center gap-2 rounded-full px-3 transition-opacity duration-press active:opacity-70">
        <BrandMark className="size-9" />
        <span className="font-serif text-xl font-medium tracking-[-0.04em]">{APP_NAME}</span>
      </Link>
      <h1 className="font-serif text-2xl font-medium leading-[30px] tracking-[-0.04em] sm:text-[32px] sm:leading-9">{title}</h1>
      <p className="mb-6 mt-2 text-body-sm text-muted sm:text-base">{body}</p>
      <div className="space-y-2">
        {onPrimary ? (
          <Button
            aria-disabled={trying}
            className={trying ? "opacity-60" : ""}
            onClick={() => {
              if (trying) return;
              triedAt = Date.now();
              setTrying(true);
              window.clearTimeout(timer.current);
              timer.current = window.setTimeout(() => setTrying(false), RETRY_SHOWN_MS);
              onPrimary();
            }}
          >
            {primaryLabel}
          </Button>
        ) : (
          <>
            {todayFirst && todayLink}
            <Link href={primaryHref ?? "/today"} className={buttonClass(todayFirst ? "neutral" : "primary")}>
              {primaryLabel}
            </Link>
          </>
        )}
        {!todayFirst && todayLink}
      </div>
    </main>
  );
}
