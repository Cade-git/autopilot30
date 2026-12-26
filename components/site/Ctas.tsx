"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { Clickwrap } from "@/components/legal/Clickwrap";
import { useToast } from "@/components/ui/Toast";
import { clickwrapReady, REFUND_PROMISE, SIGN_UP_PATH } from "@/lib/clickwrap";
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

const base = "inline-flex min-h-14 items-center justify-center rounded-full px-7 text-[17px] font-bold tracking-[-0.01em]";

/** Hero action: one primary start into sign-up. */
export function HeroCtas({ className = "" }: { className?: string }) {
  const reduce = useReducedMotion();
  return (
    <div className={className}>
      <motion.div whileTap={reduce ? undefined : tap} transition={pressSpring} className="inline-flex">
        <Link href={SIGN_UP_PATH} className={`${base} btn-action`}>
          Get Started
        </Link>
      </motion.div>
      <p className="mt-3 text-sm text-muted">No calorie counting · No{"\u00A0"}gym required · Cancel anytime in{"\u00A0"}1{"\u00A0"}tap.</p>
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
  return (
    <div className={`flex flex-col gap-3 ${className}`}>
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

/** Final closer: send people to the pricing card so the renewal terms stay next to checkout. */
export function CloseCtas({ className = "" }: { className?: string }) {
  const reduce = useReducedMotion();
  return (
    <div className={className}>
      <motion.button
        type="button"
        onClick={scrollToPrice}
        whileTap={reduce ? undefined : tap}
        transition={pressSpring}
        className={`${base} btn-action w-full sm:w-auto`}
      >
        Get Started
      </motion.button>
    </div>
  );
}
