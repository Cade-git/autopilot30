import { refreshBilling } from "./access";
import type { Account } from "./account";
import { db } from "./supabase";
import { withSide } from "./stripe";

/** The events that can change what somebody has paid for. */
const EVENTS = ["checkout.session.completed", "customer.subscription.updated", "customer.subscription.deleted", "invoice.payment_failed"];

/** The customer an event is about ("live:cus_…"), or null for events we don't use. */
export function billingCustomer(event: unknown): string | null {
  const e = event as { type?: unknown; livemode?: unknown; data?: { object?: { customer?: unknown } | null } | null } | null;
  const customer = e?.data?.object?.customer;
  if (!EVENTS.includes(String(e?.type)) || typeof customer !== "string" || !/^cus_\w{1,200}$/.test(customer)) return null;
  return withSide(customer, e?.livemode === true);
}

/**
 * Brings the customer's account up to date. Events can arrive twice or out of order, so their contents are not
 * used: they only say whose subscription to look up. False asks Stripe to send the event again later.
 */
export async function applyBillingEvent(event: unknown): Promise<boolean> {
  const customer = billingCustomer(event);
  if (!customer) return true;
  try {
    const account = await db<Account | null>("get_account_by_customer", { p_customer: customer });
    return !account || (await refreshBilling(account)) !== "unreachable";
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not apply a billing event");
    return false;
  }
}
