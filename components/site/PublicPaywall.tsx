"use client";

import { ChevronLeft } from "lucide-react";
import { motion, useReducedMotion } from "@/components/ui/motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Clickwrap } from "@/components/legal/Clickwrap";
import { Skeleton } from "@/components/layout/AppScreen";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { useToast } from "@/components/ui/Toast";
import { clickwrapReady, REFUND_PROMISE } from "@/lib/clickwrap";
import { useApp } from "@/lib/store";
import { PLANS, type PlanInterval } from "./plans";
import { pressSpring, tap } from "@/components/ui/springs";

const TIERS: PlanInterval[] = ["yearly", "monthly"];
const base = "inline-flex min-h-14 items-center justify-center rounded-full px-7 text-[17px] font-bold tracking-[-0.01em]";

/** Public paywall: clickwrap, refund copy, then account/Stripe checkout. No demo skip. */
export function PublicPaywall() {
  const { state, checked } = useApp();
  const router = useRouter();
  const toast = useToast();
  const reduce = useReducedMotion();
  const [interval, setInterval] = useState<PlanInterval>("yearly");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [closed, setClosed] = useState(false);
  const readyPlan = !!state?.profile && !!state.targets && state.plan.length > 0;
  const ready = clickwrapReady(agreed);
  const plan = PLANS[interval];

  useEffect(() => {
    if (!checked) return;
    if (!readyPlan) router.replace("/onboarding");
    else if (state?.access === "paid") router.replace("/today");
  }, [checked, readyPlan, router, state?.access]);

  async function checkout() {
    if (!ready) return;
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

  if (!state || !readyPlan) return <Skeleton />;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(12px+env(safe-area-inset-top))]">
      <Link href="/onboarding/plan" className="-ml-2 mb-2 inline-flex min-h-11 min-w-11 items-center gap-0.5 self-start px-2 font-semibold text-action">
        <ChevronLeft size={20} aria-hidden />
        Back
      </Link>
      <p className="text-sm font-semibold text-action">Simple pricing</p>
      <h1 className="mt-2 font-serif text-[32px] font-medium leading-[1.05] tracking-[-0.04em]">Pick a plan. Follow the screen.</h1>
      <p className="mt-3 text-[15px] leading-snug text-muted">
        Meals, grocery list, steps, and drive-thru orders are already decided. {REFUND_PROMISE}.
      </p>

      <div className="mt-5">
        <SlidingPills
          items={[
            { id: "yearly", label: "Yearly" },
            { id: "monthly", label: "Monthly" },
          ]}
          value={interval}
          onChange={setInterval}
          layoutId="public-price-interval"
          ariaLabel="Billing interval"
          role="radiogroup"
        />
      </div>

      <div className="mt-4 grid gap-3">
        {TIERS.map((id) => {
          const option = PLANS[id];
          const selected = interval === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={selected}
              onClick={() => setInterval(id)}
              className={`rounded-card border p-5 text-left transition-colors ${
                selected ? "border-action bg-pale shadow-card" : "border-line bg-surface"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-ink">{option.name}</p>
                {option.badge && (
                  <span className="rounded-full bg-action px-2.5 py-1 text-xs font-bold text-white">{option.badge}</span>
                )}
              </div>
              <p className="mt-2 font-serif text-[34px] font-medium leading-none tracking-[-0.04em]">{option.price}</p>
              <p className="mt-2 text-sm text-muted">{option.detail}</p>
            </button>
          );
        })}
      </div>

      <div className="mt-auto space-y-3 pt-6">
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
          className={`${base} btn-action w-full disabled:cursor-not-allowed disabled:bg-disabled disabled:shadow-none`}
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
    </main>
  );
}
