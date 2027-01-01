"use client";

import Link from "next/link";
import { useState } from "react";
import { Clickwrap } from "@/components/legal/Clickwrap";
import { useToast } from "@/components/ui/Toast";
import { clickwrapReady, GET_STARTED_PATH, REFUND_PROMISE } from "@/lib/clickwrap";
import { ELIGIBILITY_NOTE } from "@/lib/config";
import { isPaywallEnabled } from "@/lib/flags";
import { FinePrint } from "./FinePrint";
import { usePlanChoice } from "./PlanChoice";
import { PLANS } from "./plans";
import { useSignedIn } from "./SignedIn";
import { StartLink } from "./StartLink";

export function useCheckout() {
  const toast = useToast();
  const { interval } = usePlanChoice();
  const [busy, setBusy] = useState(false);
  const [closed, setClosed] = useState(false);

  async function checkout() {
    setBusy(true);
    setClosed(false);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interval }),
      });
      if (res.status === 503) {
        setClosed(true);
        setBusy(false);
        return;
      }
      if (!res.ok) throw new Error(`Checkout failed: ${res.status}`);
      const { url } = (await res.json()) as { url: string };
      window.location.assign(url);
    } catch {
      toast("Checkout didn't open. Please try again.");
      setBusy(false);
    }
  }
  return { checkout, busy, interval, closed };
}

const base = "inline-flex min-h-14 items-center justify-center rounded-full px-7 text-[17px] font-bold tracking-[-0.01em] transition-transform duration-150 active:scale-[0.97]";

/** One free-mode phrase on every landing CTA. Paid-mode copy stays behind the paywall flag. */
export const FREE_ACCOUNT_NOTE = "Free account · No credit card";

/** Hero action: one primary start into the quiz, with Legal's line directly under it. */
export function HeroCtas({ className = "" }: { className?: string }) {
  if (useSignedIn()) {
    return (
      <div className={className}>
        <Link href="/today" className={`${base} btn-action w-full sm:w-auto sm:min-w-56`}>
          Open my plan
        </Link>
      </div>
    );
  }
  return (
    <div className={className}>
      <StartLink href={GET_STARTED_PATH} className={`${base} btn-action w-full sm:w-auto sm:min-w-56`}>
        Get Started
      </StartLink>
      <FinePrint className="mt-3 text-muted" />
      <p className="mt-1.5 text-[15px] font-semibold">
        {isPaywallEnabled()
          ? <>Paid subscription: {PLANS.yearly.price} or {PLANS.monthly.price}. Renews automatically until you cancel.</>
          : FREE_ACCOUNT_NOTE}
      </p>
    </div>
  );
}

/** Price-section checkout, with the selected plan's renewal terms beside the button. */
export function PriceCtas({ className = "" }: { className?: string }) {
  const { checkout, busy, interval, closed } = useCheckout();
  const plan = PLANS[interval];
  const [agreed, setAgreed] = useState(false);
  const ready = clickwrapReady(agreed);
  const signedIn = useSignedIn();
  if (!isPaywallEnabled()) {
    if (signedIn) {
      return (
        <div className={`flex flex-col gap-3 ${className}`}>
          <Link href="/today" className={`${base} btn-action mt-1 w-full md:max-lg:max-w-[20rem]`}>
            Open my plan
          </Link>
          <FinePrint />
        </div>
      );
    }
    return (
      <div className={`flex flex-col gap-3 ${className}`}>
        {/* On a tablet this block is one wide column: the button keeps a button's width instead of running edge to edge. */}
        <StartLink href={GET_STARTED_PATH} className={`${base} btn-action mt-1 w-full md:max-lg:max-w-[20rem]`}>
          Get Started
        </StartLink>
        <FinePrint />
        <p className="text-sm leading-snug text-muted">
          {FREE_ACCOUNT_NOTE}. Take the quiz, then create a free account with Google or email so your plan saves across devices.
        </p>
        <p className="text-sm">
          <Link href="/signin" className="inline-flex min-h-11 items-center font-semibold text-link underline underline-offset-2">
            Already have an account?
          </Link>
        </p>
      </div>
    );
  }
  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      <p className="text-sm leading-snug text-muted">{ELIGIBILITY_NOTE}.</p>
      <Clickwrap checked={agreed} onChange={setAgreed} />
      {closed && (
        <p role="status" className="rounded-2xl border border-line bg-pale px-4 py-3 text-sm leading-snug text-ink">
          Checkout isn't open yet. Please try again in a little while.
        </p>
      )}
      <button
        type="button"
        onClick={checkout}
        disabled={busy || !ready}
        aria-disabled={busy || !ready}
        className={`${base} btn-action mt-1 w-full disabled:cursor-not-allowed disabled:bg-disabled disabled:shadow-none`}
      >
        {busy ? "Opening…" : ready ? "Start Your Plan" : "Agree to continue"}
      </button>
      <FinePrint />
      <p className="text-sm leading-snug text-muted">
        {plan.renew} {REFUND_PROMISE}
      </p>
      <p className="text-sm">
        <Link href="/restore" className="inline-flex min-h-11 items-center font-semibold text-link underline underline-offset-2">
          Already bought it?
        </Link>
      </p>
    </div>
  );
}

/** Final closer: same quiz-first Get Started path as the hero. */
export function CloseCtas({ className = "" }: { className?: string }) {
  const signedIn = useSignedIn();
  const Go = signedIn ? Link : StartLink;
  return (
    <div className={className}>
      <Go href={signedIn ? "/today" : GET_STARTED_PATH} className={`${base} btn-action w-full sm:w-auto sm:min-w-56`}>
        {signedIn ? "Open my plan" : "Get Started"}
      </Go>
      <FinePrint className="mt-3 text-white/80" />
      {!isPaywallEnabled() && !signedIn && <p className="mt-1.5 text-[15px] font-semibold">{FREE_ACCOUNT_NOTE}</p>}
    </div>
  );
}
