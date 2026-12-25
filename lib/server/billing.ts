/**
 * What Stripe's webhooks tell us. Access is read from Stripe itself (lib/server/access.ts), so these
 * events only record what happened. Put database writes or emails in `recordBilling`.
 */
export type BillingChange =
  | { kind: "started"; subscription: string }
  | { kind: "changed"; subscription: string; status: string; ending: boolean }
  | { kind: "ended"; subscription: string }
  | { kind: "payment_failed"; subscription: string; attempt: number };

type Fields = Record<string, unknown>;
const isFields = (v: unknown): v is Fields => typeof v === "object" && v !== null;
const idOf = (v: unknown) => (typeof v === "string" ? v : isFields(v) && typeof v.id === "string" ? v.id : null);
const inside = (v: unknown, key: string) => (isFields(v) ? v[key] : undefined);

/** null for events we don't use, or that aren't about a subscription. */
export function readBillingEvent(event: unknown): BillingChange | null {
  const o = inside(inside(event, "data"), "object");
  if (!isFields(o)) return null;
  switch (inside(event, "type")) {
    case "checkout.session.completed": {
      const subscription = idOf(o.subscription);
      return o.mode === "subscription" && subscription ? { kind: "started", subscription } : null;
    }
    case "customer.subscription.updated": {
      const subscription = idOf(o);
      const ending = o.cancel_at_period_end === true || typeof o.cancel_at === "number";
      return subscription ? { kind: "changed", subscription, status: String(o.status), ending } : null;
    }
    case "customer.subscription.deleted": {
      const subscription = idOf(o);
      return subscription ? { kind: "ended", subscription } : null;
    }
    case "invoice.payment_failed": {
      // Older API versions keep the subscription at the top level.
      const subscription = idOf(inside(inside(o.parent, "subscription_details"), "subscription")) ?? idOf(o.subscription);
      return subscription ? { kind: "payment_failed", subscription, attempt: Number(o.attempt_count) || 1 } : null;
    }
    default:
      return null;
  }
}

/** Stripe can send an event twice or out of order, so anything added here must cope with both. */
export function recordBilling(change: BillingChange): void {
  console.info("billing", JSON.stringify(change));
}
