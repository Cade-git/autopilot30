export type PlanInterval = "yearly" | "monthly";

export const PLANS: Record<
  PlanInterval,
  { id: PlanInterval; name: string; price: string; detail: string; renew: string; badge?: string }
> = {
  yearly: {
    id: "yearly",
    name: "Yearly",
    price: "$39.99/yr",
    detail: "$3.33/mo · Save 74%",
    renew: "Renews at $39.99 each year until you cancel.",
    badge: "Best Value",
  },
  monthly: {
    id: "monthly",
    name: "Monthly",
    price: "$12.99/mo",
    detail: "Billed monthly",
    renew: "Renews at $12.99 each month until you cancel.",
  },
};
