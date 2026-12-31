"use client";

import { SlidingPills } from "@/components/ui/SlidingPills";
import { REFUND_PROMISE } from "@/lib/clickwrap";
import { isPaywallEnabled } from "@/lib/flags";
import { usePlanChoice } from "./PlanChoice";
import { PriceCtas } from "./Ctas";
import { PLANS, type PlanInterval } from "./plans";
import { Reveal } from "./Reveal";

const TIERS: PlanInterval[] = ["yearly", "monthly"];

export function Pricing() {
  const { interval, setInterval } = usePlanChoice();
  const paywall = isPaywallEnabled();

  return (
    <Reveal>
      <p className="text-sm font-semibold text-action">{paywall ? "Simple pricing" : "Free account · No credit card"}</p>
      <h2 className="landing-h2 mt-2">
        {paywall ? "Pick a plan. Follow the screen." : "Start free. Follow the screen."}
      </h2>
      <p className="mt-3 max-w-[28rem] text-pretty text-lg leading-snug text-muted">
        {paywall
          ? <>Meals, grocery list, steps, and <span className="whitespace-nowrap">drive-thru</span> orders are already decided. Subscriptions renew automatically until you cancel. {REFUND_PROMISE}.</>
          : <>{"Creating an account is free, and right now it includes the full app: meals, grocery list, steps, and "}<span className="whitespace-nowrap">drive-thru</span>{" orders. We don't ask for a card, so nothing can charge you or renew. Paid subscriptions aren't on sale right now."}</>}
      </p>

      {paywall && (
        <>
          <div className="mt-6">
            <SlidingPills
              items={[
                { id: "yearly", label: "Yearly" },
                { id: "monthly", label: "Monthly" },
              ]}
              value={interval}
              onChange={setInterval}
              layoutId="price-interval"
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
        </>
      )}

      <PriceCtas className="mt-6" />
    </Reveal>
  );
}
