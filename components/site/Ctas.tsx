"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { NO_CONNECTION, useToast } from "@/components/ui/Toast";
import { isDemo } from "@/lib/demo";
import { useApp } from "@/lib/store";
import type { AppState } from "@/lib/types";
import { usePlanChoice } from "./PlanChoice";
import { PLANS } from "./plans";
import { pressSpring, tap } from "./springs";

export function useCheckout() {
  const toast = useToast();
  const { interval } = usePlanChoice();
  const [busy, setBusy] = useState(false);

  async function checkout() {
    setBusy(true);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interval }),
      });
      if (res.status === 503) {
        toast("Checkout isn't open yet. You can try the free demo.");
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
  return { checkout, busy, interval };
}

export function useStartDemo() {
  const { startDemo } = useApp();
  const router = useRouter();
  const toast = useToast();
  return async () => {
    if (await startDemo()) router.push("/today");
    else toast(NO_CONNECTION);
  };
}

export function demoLabel(state: AppState | null, fresh: string) {
  if (!state?.profile || state.access === "none") return fresh;
  return isDemo(state) ? "Open the demo" : "Open my plan";
}

export function scrollToPrice() {
  document.getElementById("price")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

const base = "inline-flex min-h-14 items-center justify-center rounded-full px-7 text-[17px] font-bold tracking-[-0.01em]";

/** Hero actions: try the live demo first, then jump to pricing. */
export function HeroCtas({ className = "" }: { className?: string }) {
  const { state } = useApp();
  const startDemo = useStartDemo();
  const reduce = useReducedMotion();
  return (
    <div className={className}>
      <div className="flex flex-col gap-3 sm:flex-row">
        <motion.button
          type="button"
          onClick={startDemo}
          disabled={!state}
          whileTap={reduce ? undefined : tap}
          transition={pressSpring}
          className={`${base} btn-action`}
        >
          {demoLabel(state, "Try Interactive Demo")}
        </motion.button>
        <motion.button
          type="button"
          onClick={scrollToPrice}
          whileTap={reduce ? undefined : tap}
          transition={pressSpring}
          className={`${base} btn-sheen border border-line text-ink`}
        >
          Get Started
        </motion.button>
      </div>
      <p className="mt-3 text-sm text-muted">No calorie counting · No{"\u00A0"}gym required · Cancel anytime in{"\u00A0"}1{"\u00A0"}tap.</p>
    </div>
  );
}

/** Price-section checkout, with the selected plan's renewal terms beside the button. */
export function PriceCtas({ className = "" }: { className?: string }) {
  const { checkout, busy, interval } = useCheckout();
  const reduce = useReducedMotion();
  const plan = PLANS[interval];
  return (
    <div className={className}>
      <motion.button
        type="button"
        onClick={checkout}
        disabled={busy}
        whileTap={reduce ? undefined : tap}
        transition={pressSpring}
        className={`${base} btn-action w-full`}
      >
        {busy ? "Opening…" : "Start Your Plan"}
      </motion.button>
      <p className="mt-3 text-sm leading-snug text-muted">
        {plan.renew} Cancel anytime in 1 tap.
      </p>
      <p className="mt-1 text-sm">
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
