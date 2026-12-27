import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { BillingPlan } from "../config";
import { liveKey, stripeKey, stripePriceId } from "./env";
import type { Account } from "./account";

/** The few Stripe calls the app needs, over plain HTTPS. What they say is copied to the account by lib/server/access.ts. */
const STRIPE = "https://api.stripe.com/v1";
/** Pinned, so a change of the account's default version cannot rename fields under us. */
const VERSION = "2026-12-16.endive";
const PRODUCT = "autopilot30";

type Unreachable = "unreachable";
type Form = Record<string, string>;

function call(method: "GET" | "POST" | "DELETE", path: string, form?: Form, headers: Record<string, string> = {}): Promise<Response> {
  return fetch(`${STRIPE}/${path}`, {
    method,
    // fetch adds the form Content-Type itself for URLSearchParams.
    body: form && new URLSearchParams(form),
    headers: { Authorization: `Bearer ${stripeKey()}`, "Stripe-Version": VERSION, ...headers },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
}

async function create(path: string, form: Form, key?: string): Promise<{ id: string; url?: string }> {
  const res = await call("POST", path, form, key ? { "Idempotency-Key": key } : {});
  if (!res.ok) throw new Error(`Stripe refused ${path}: ${res.status}`);
  return (await res.json()) as { id: string; url?: string };
}

async function read<T>(path: string): Promise<T | null | Unreachable> {
  if (!stripeKey()) return "unreachable";
  try {
    const res = await call("GET", path);
    if (res.status === 404) return null;
    return res.ok ? ((await res.json()) as T) : "unreachable";
  } catch {
    return "unreachable";
  }
}

const secureUrl = (url: string | null | undefined) => (url?.startsWith("https://") ? url : null);

type Ids = Pick<Account, "stripe_customer_id" | "stripe_subscription_id" | "livemode">;
/** Live and test data are separate worlds in Stripe, so an id counts only on the side it came from. */
const thisSide = (a: Ids, id: string | null) => {
  const live = liveKey();
  return id && (live === null || live === a.livemode) ? id : null;
};
export const customerId = (a: Ids) => thisSide(a, a.stripe_customer_id);
export const subscriptionId = (a: Ids) => thisSide(a, a.stripe_subscription_id);

/** One Stripe customer per account. Requests that arrive together get the same one. */
export async function createCustomer(userId: string, email: string): Promise<string> {
  const { id } = await create("customers", { email, "metadata[product]": PRODUCT, "metadata[user]": userId }, `customer-${userId}-${Math.floor(Date.now() / 3_600_000)}`);
  return id;
}

/**
 * Creates a hosted checkout page and returns its address and id. `previous` is the last page this
 * account opened. Requests that arrive together share one key, so Stripe makes one page: a repeat
 * gets the same page, and a different plan is refused. The key changes every ten minutes.
 */
export async function createCheckout(
  { site, plan, price, userId, customer, previous, creator }:
  { site: string; plan: BillingPlan; price: string; userId: string; customer: string; previous: string; creator: string | null },
): Promise<{ url: string; id: string }> {
  const key = createHash("sha256").update(`${customer}-${previous}-${Math.floor(Date.now() / 600_000)}`).digest("hex");
  const { url, id } = await create("checkout/sessions", {
    mode: "subscription",
    customer,
    // Cards and wallets settle at once, so buyers never wait for access.
    "allowed_payment_method_types[0]": "card",
    "line_items[0][price]": price,
    "line_items[0][quantity]": "1",
    client_reference_id: userId,
    "metadata[product]": PRODUCT,
    "metadata[plan]": plan,
    "subscription_data[metadata][product]": PRODUCT,
    "subscription_data[metadata][user]": userId,
    // On the subscription too, so that Stripe copies it to every later invoice.
    ...(creator && { "metadata[creator_code]": creator, "subscription_data[metadata][creator_code]": creator }),
    "custom_text[submit][message]": `Renews automatically every ${plan === "yearly" ? "year" : "month"} until you cancel. Cancel any time at ${site}/account.`,
    success_url: `${site}/api/checkout/return`,
    cancel_url: `${site}/#price`,
  }, `checkout-${key}`);
  const page = secureUrl(url);
  if (!page) throw new Error("Stripe returned no checkout address");
  return { url: page, id };
}

/** The payment page an account opened last, if it can still be paid. */
export async function openCheckout(id: string): Promise<{ url: string; plan: string; creator: string | null } | null | Unreachable> {
  if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(id)) return null;
  const s = await read<{ status?: string; url?: string | null; metadata?: Form | null }>(`checkout/sessions/${id}`);
  if (!s || s === "unreachable") return s;
  const url = s.status === "open" ? secureUrl(s.url) : null;
  return url ? { url, plan: s.metadata?.plan ?? "", creator: s.metadata?.creator_code ?? null } : null;
}

/** Closes a payment page, so it can no longer be paid. */
export async function closeCheckout(id: string): Promise<void> {
  await create(`checkout/sessions/${id}/expire`, {});
}

export interface Subscription {
  id: string;
  status: string;
  plan: BillingPlan | null;
  /** Unix seconds. */
  periodStart: number | null;
  periodEnd: number | null;
  cancelsAt: number | null;
}

interface RawSubscription {
  id: string;
  status: string;
  created: number;
  cancel_at?: number | null;
  cancel_at_period_end?: boolean;
  metadata?: Form | null;
  items?: { data: { current_period_start?: number; current_period_end?: number; price?: { id?: string } }[] };
}

const USABLE = ["active", "trialing"];
/** Not over, but Stripe is waiting for a working card. */
export const UNPAID = ["past_due", "unpaid", "paused"];
const rank = (s: RawSubscription) => (USABLE.includes(s.status) ? 0 : UNPAID.includes(s.status) ? 1 : 2);

async function listSubscriptions(customer: string): Promise<RawSubscription[] | Unreachable> {
  const found = await read<{ data: RawSubscription[] }>(`subscriptions?customer=${customer}&status=all&limit=100`);
  if (found === "unreachable") return found;
  return (found?.data ?? []).filter((s) => s.metadata?.product === PRODUCT);
}

/** The customer's subscription that matters: a working one, else one waiting for a card, else the newest. */
export async function currentSubscription(customer: string): Promise<Subscription | null | Unreachable> {
  const all = await listSubscriptions(customer);
  if (all === "unreachable") return all;
  const [s, second] = all.sort((a, b) => rank(a) - rank(b) || b.created - a.created);
  if (!s) return null;
  if (second && rank(second) < 2) console.error(`Stripe customer ${customer} has two running subscriptions`);
  const item = s.items?.data[0];
  const price = item?.price?.id;
  return {
    id: s.id,
    status: s.status,
    plan: price === stripePriceId("yearly") ? "yearly" : price === stripePriceId("monthly") ? "monthly" : null,
    periodStart: item?.current_period_start ?? null,
    periodEnd: item?.current_period_end ?? null,
    cancelsAt: s.cancel_at ?? (s.cancel_at_period_end ? (item?.current_period_end ?? null) : null),
  };
}

/** Closes every payment page and ends every subscription now, for an account that is being deleted. Throws unless all of it worked. */
export async function endBilling(customer: string): Promise<void> {
  // Pages first: one that is still open could be paid after the account is gone.
  const pages = await read<{ data: { id: string }[] }>(`checkout/sessions?customer=${customer}&status=open&limit=100`);
  if (pages === "unreachable") throw new Error("Stripe could not be reached");
  for (const page of pages?.data ?? []) await closeCheckout(page.id);
  const all = await listSubscriptions(customer);
  if (all === "unreachable") throw new Error("Stripe could not be reached");
  for (const s of all) {
    if (["canceled", "incomplete_expired"].includes(s.status)) continue;
    const res = await call("DELETE", `subscriptions/${s.id}`);
    if (!res.ok && res.status !== 404) throw new Error(`Stripe refused to end a subscription: ${res.status}`);
  }
}

/** Stripe's own page for changing the card, seeing invoices and cancelling. */
export async function portalUrl(customer: string, returnTo: string, cancel: string | null = null): Promise<string> {
  const form = { customer, return_url: returnTo };
  if (cancel) {
    // Straight to the cancel step. Stripe refuses this when it is already cancelled; then show the whole portal.
    const res = await call("POST", "billing_portal/sessions", {
      ...form, "flow_data[type]": "subscription_cancel", "flow_data[subscription_cancel][subscription]": cancel,
    });
    const url = res.ok ? secureUrl(((await res.json()) as { url?: string }).url) : null;
    if (url) return url;
  }
  const url = secureUrl((await create("billing_portal/sessions", form)).url);
  if (!url) throw new Error("Stripe returned no portal address");
  return url;
}

export interface Invoice {
  id: string;
  status: string;
  /** The first one of a subscription, not a renewal. */
  first: boolean;
  creator: string | null;
  subscription: string | null;
  cents: number;
  currency: string;
  livemode: boolean;
  /** Seconds. */
  paidAt: number;
}

/** One of our invoices with the creator who sent the buyer; null for other products' invoices. */
export async function findInvoice(id: string): Promise<Invoice | null | Unreachable> {
  if (!/^in_\w{1,200}$/.test(id)) return null;
  const found = await read<{
    id: string; status: string | null; billing_reason: string | null; amount_paid: number; currency: string; livemode: boolean; created: number;
    status_transitions?: { paid_at?: number | null } | null;
    parent?: { subscription_details?: { subscription?: string | null; metadata?: Form | null } | null } | null;
  }>(`invoices/${id}`);
  if (!found || found === "unreachable") return found;
  const from = found.parent?.subscription_details;
  if (from?.metadata?.product !== PRODUCT) return null;
  return {
    id: found.id, status: found.status ?? "", first: found.billing_reason === "subscription_create", creator: from.metadata.creator_code ?? null,
    subscription: from.subscription ?? null, cents: found.amount_paid, currency: found.currency, livemode: found.livemode,
    paidAt: found.status_transitions?.paid_at ?? found.created,
  };
}

/** The invoice that a payment ("pi_…") paid. */
export async function invoiceOfPayment(payment: string): Promise<string | null | Unreachable> {
  if (!/^pi_\w{1,200}$/.test(payment)) return null;
  const query = new URLSearchParams({ "payment[type]": "payment_intent", "payment[payment_intent]": payment, limit: "1" });
  const found = await read<{ data: { invoice: string }[] }>(`invoice_payments?${query}`);
  return found === "unreachable" ? found : (found?.data[0]?.invoice ?? null);
}

/** The refunds of a charge ("ch_…") that went through. */
export async function refundsOf(charge: string): Promise<{ id: string; cents: number; at: number; payment: string | null }[] | Unreachable> {
  if (!/^(ch|py)_\w{1,200}$/.test(charge)) return [];
  const found = await read<{ data: { id: string; amount: number; created: number; status: string | null; payment_intent: string | null }[] }>(`refunds?charge=${charge}&limit=100`);
  if (found === "unreachable") return found;
  return (found?.data ?? []).filter((r) => r.status === "succeeded").map((r) => ({ id: r.id, cents: r.amount, at: r.created, payment: r.payment_intent }));
}

/** A chargeback, and whether the money is gone. */
export async function findDispute(id: string): Promise<{ id: string; cents: number; at: number; payment: string | null; lost: boolean } | null | Unreachable> {
  if (!/^(dp|du)_\w{1,200}$/.test(id)) return null;
  const found = await read<{ id: string; amount: number; created: number; status: string; payment_intent: string | null }>(`disputes/${id}`);
  if (!found || found === "unreachable") return found;
  return { id: found.id, cents: found.amount, at: found.created, payment: found.payment_intent, lost: found.status === "lost" };
}

/** Checks a `Stripe-Signature` header against the raw request body. */
export function validSignature(body: string, header: string | null, secret: string, nowMs = Date.now()): boolean {
  const parts = (header ?? "").split(",").map((p) => p.trim().split("="));
  const t = parts.find(([k]) => k === "t")?.[1];
  if (!t || !/^\d{1,12}$/.test(t) || Math.abs(nowMs / 1000 - Number(t)) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${body}`).digest();
  return parts.some(([k, v]) => {
    if (k !== "v1" || !v) return false;
    const given = Buffer.from(v, "hex");
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}
