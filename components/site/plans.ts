import { PRICES } from "@/lib/config";

export type PlanInterval = "yearly" | "monthly";

const yearly = PRICES.yearly.toFixed(2);
const monthly = PRICES.monthly.toFixed(2);
const yearlyMonthly = (PRICES.yearly / 12).toFixed(2);
const savePct = Math.round((1 - PRICES.yearly / (PRICES.monthly * 12)) * 100);

export const PLANS: Record<
  PlanInterval,
  { id: PlanInterval; name: string; price: string; detail: string; renew: string; badge?: string }
> = {
  yearly: {
    id: "yearly",
    name: "Yearly",
    price: `$${yearly}/yr`,
    detail: `$${yearlyMonthly}/mo · Save ${savePct}%`,
    renew: `Renews automatically at $${yearly} each year until you cancel.`,
    badge: "Best Value",
  },
  monthly: {
    id: "monthly",
    name: "Monthly",
    price: `$${monthly}/mo`,
    detail: "Billed monthly",
    renew: `Renews automatically at $${monthly} each month until you cancel.`,
  },
};
