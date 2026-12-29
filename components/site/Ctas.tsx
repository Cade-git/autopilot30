"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { Clickwrap } from "@/components/legal/Clickwrap";
import { useToast } from "@/components/ui/Toast";
import { clickwrapReady, GET_STARTED_PATH, REFUND_PROMISE } from "@/lib/clickwrap";
import { ELIGIBILITY_NOTE } from "@/lib/config";
import { isPaywallEnabled } from "@/lib/flags";
import { usePlanChoice } from "./PlanChoice";
import { PLANS } from "./plans";
import { pressSpring, tap } from "./springs";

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

export function scrollToPrice() {
  document.getElementById("price")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

const base = "press inline-flex min-h-14 items-center justify-center rounded-full px-7 text-[17px] font-semibold tracking-[-0.01em]";

/** One free-mode phrase on every landing CTA. Paid-mode copy stays behind the paywall flag. */
export const FREE_ACCOUNT_NOTE = "Free account · No credit card";

/** Hero action: one primary start into the quiz. */
export function HeroCtas({ className = "" }: { className?: string }) {
  const reduce = useReducedMotion();
  return (
    <div className={className}>
      <motion.div whileTap={reduce ? undefined : tap} transition={pressSpring} className="inline-flex">
        <Link href={GET_STARTED_PATH} className={`${base} btn-action`}>
          Get Started
        </Link>
      </motion.div>
      <p className="mt-3 text-sm text-muted">
        {isPaywallEnabled()
          ? <>Paid subscription: {PLANS.yearly.price} or {PLANS.monthly.price}. Renews automatically until you cancel.</>
          : FREE_ACCOUNT_NOTE}
      </p>
      <p className="mt-1 text-sm text-muted">{ELIGIBILITY_NOTE}.</p>
    </div>
  );
}

/** Price-section checkout, with the selected plan's renewal terms beside the button. */
export function PriceCtas({ className = "" }: { className?: string }) {
  const { checkout, busy, interval, closed } = useCheckout();
  const reduce = useReducedMotion();
  const plan = PLANS[interval];
  const [agreed, setAgreed] = useState(false);
  const ready = clickwrapReady(agreed);
  if (!isPaywallEnabled()) {
    return (
      <div className={`flex flex-col gap-3 ${className}`}>
        <motion.div whileTap={reduce ? undefined : tap} transition={pressSpring}>
          <Link href={GET_STARTED_PATH} className={`${base} btn-action mt-1 w-full`}>
            Start Free
          </Link>
        </motion.div>
        <Link href={GET_STARTED_PATH} className="inline-flex min-h-11 w-full items-center justify-center text-[15px] font-semibold text-link underline underline-offset-2">
          Create Free Account
        </Link>
        <p className="text-sm leading-snug text-muted">
          {FREE_ACCOUNT_NOTE}. {ELIGIBILITY_NOTE}. Take the quiz, then create a free account with Google or email so your plan saves across devices.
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
      <motion.button
        type="button"
        onClick={checkout}
        disabled={busy || !ready}
        aria-disabled={busy || !ready}
        whileTap={reduce || !ready ? undefined : tap}
        transition={pressSpring}
        className={`${base} btn-action mt-1 w-full disabled:cursor-not-allowed disabled:bg-disabled disabled:shadow-none`}
      >
        {busy ? "Opening…" : ready ? "Start Your Plan" : "Agree to continue"}
      </motion.button>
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
  const reduce = useReducedMotion();
  return (
    <div className={className}>
      <motion.div whileTap={reduce ? undefined : tap} transition={pressSpring} className="w-full sm:w-auto">
        <Link href={GET_STARTED_PATH} className={`${base} btn-action min-h-14 w-full px-8 sm:min-h-14 sm:w-auto`}>
          Get Started
        </Link>
      </motion.div>
      {!isPaywallEnabled() && (
        <p className="mt-3 text-center text-sm text-white/70">{FREE_ACCOUNT_NOTE}</p>
      )}
      <p className="mt-1 text-center text-sm text-white/70">{ELIGIBILITY_NOTE}.</p>
    </div>
  );
}
