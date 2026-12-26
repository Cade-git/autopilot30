"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/layout/AppScreen";
import { Button } from "@/components/ui/Button";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { REFUND_PROMISE } from "@/lib/clickwrap";
import { PLANS, type PlanInterval } from "@/components/site/plans";
import { useApp } from "@/lib/store";

const TIERS: PlanInterval[] = ["yearly", "monthly"];

/** Demo-only paywall: inspect pricing, then skip Stripe and open the quiz-generated app. */
export function DemoPaywall() {
  const { state, checked, enterDemoApp } = useApp();
  const router = useRouter();
  const [interval, setInterval] = useState<PlanInterval>("yearly");
  const ready = !!state?.profile && !!state.targets && state.plan.length > 0;

  useEffect(() => {
    if (!checked) return;
    if (!ready) router.replace("/demo");
  }, [checked, ready, router]);

  if (!state || !ready) return <Skeleton />;

  function skip() {
    enterDemoApp();
    router.push("/today");
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(20px+env(safe-area-inset-top))]">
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
          layoutId="demo-price-interval"
          ariaLabel="Billing interval"
          role="radiogroup"
        />
      </div>

      <div className="mt-4 grid gap-3">
        {TIERS.map((id) => {
          const plan = PLANS[id];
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
                <p className="text-sm font-semibold text-ink">{plan.name}</p>
                {plan.badge && (
                  <span className="rounded-full bg-action px-2.5 py-1 text-xs font-bold text-white">{plan.badge}</span>
                )}
              </div>
              <p className="mt-2 font-serif text-[34px] font-medium leading-none tracking-[-0.04em]">{plan.price}</p>
              <p className="mt-2 text-sm text-muted">{plan.detail}</p>
            </button>
          );
        })}
      </div>

      <div className="mt-auto space-y-3 pt-6">
        <Button type="button" onClick={skip} className="min-h-14 text-[17px]">
          Skip paywall → Enter Demo App
        </Button>
        <p className="text-center text-sm leading-snug text-muted">
          Demo only. This opens your quiz-generated plan on this device, with no account and no checkout.
        </p>
      </div>
    </main>
  );
}
