import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { APP_NAME } from "../config";
import type { BillingPlan } from "../config";
import { accessSecret, liveKey, stripeKey } from "./env";
import { newRestoreCode, showRestoreCode } from "./restoreCode";

/** The few Stripe calls the app needs, over plain HTTPS. Stripe is the only record of who subscribes. */
const STRIPE = "https://api.stripe.com/v1";
/** Pinned, so a change of the account's default version cannot rename fields under us. */
const VERSION = "2026-12-16.endive";
const PRODUCT = "autopilot30";
/** New plans one subscription can make each month. Far more than one person needs, too few to share around. */
export const MAX_PLANS = 30;
/** Times a restore code can open the subscription on another device each year. */
export const MAX_RESTORES = 10;
/** After a failed renewal, how long access lasts while Stripe retries the card. */
const LATE_PAYMENT_GRACE = 7 * 86_400;

type Unreachable = "unreachable";

function call(path: string, form?: Record<string, string>, headers: Record<string, string> = {}): Promise<Response> {
  return fetch(`${STRIPE}/${path}`, {
    method: form ? "POST" : "GET",
    // fetch adds the form Content-Type itself for URLSearchParams.
    body: form && new URLSearchParams(form),
    headers: { Authorization: `Bearer ${stripeKey()}`, "Stripe-Version": VERSION, ...headers },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
}

async function create(path: string, form: Record<string, string>, key?: string): Promise<{ id: string; url?: string }> {
  const res = await call(path, form, key ? { "Idempotency-Key": key } : {});
  if (!res.ok) throw new Error(`Stripe refused ${path}: ${res.status}`);
  return (await res.json()) as { id: string; url?: string };
}

const secureUrl = (url: string | null | undefined) => (url?.startsWith("https://") ? url : null);

/**
 * Creates a hosted checkout page and returns its address and id. `previous` is the last page this
 * browser opened. Requests that arrive together share one key, so Stripe makes one page: a repeat
 * gets the same page, and a different plan is refused. The key changes every ten minutes.
 */
export async function createCheckout(
  { site, plan, price, nonceHash, previous }: { site: string; plan: BillingPlan; price: string; nonceHash: string; previous: string },
): Promise<{ url: string; id: string }> {
  const attempt = `${nonceHash}-${previous}-${Math.floor(Date.now() / 600_000)}`;
  const code = newRestoreCode(attempt, accessSecret()!);
  const key = createHash("sha256").update(attempt).digest("hex");
  const how = `To use ${APP_NAME} on another device, open ${site}/restore and enter ${showRestoreCode(code)}`;
  // Made first so the code is printed on every invoice. Checkout adds the buyer's email to it.
  const customer = await create("customers", { "metadata[product]": PRODUCT, "invoice_settings[footer]": how }, `customer-${key}`);
  const { url, id } = await create("checkout/sessions", {
    mode: "subscription",
    customer: customer.id,
    // Cards and wallets settle at once, so the return page can trust "paid".
    "allowed_payment_method_types[0]": "card",
    "line_items[0][price]": price,
    "line_items[0][quantity]": "1",
    "metadata[product]": PRODUCT,
    "metadata[browser]": nonceHash,
    "metadata[plan]": plan,
    "subscription_data[metadata][product]": PRODUCT,
    "subscription_data[metadata][restore]": code,
    // Shown in Stripe's customer portal.
    "subscription_data[description]": how,
    "custom_text[submit][message]": `Renews automatically every ${plan === "yearly" ? "year" : "month"} until you cancel. Cancel any time at ${site}/restore or in the app, under Progress.`,
    success_url: `${site}/api/checkout/return?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${site}/#price`,
  }, `checkout-${key}`);
  const page = secureUrl(url);
  if (!page) throw new Error("Stripe returned no checkout address");
  return { url: page, id };
}

export interface Subscription {
  /** "live:sub_…" or "test:sub_…", so one side's purchases never count on the other. */
  id: string;
  /** Paid up, or late but still within the grace period. */
  valid: boolean;
  /** Not over, but Stripe is waiting for a working card. */
  needsPayment: boolean;
  customer: string;
  restoreCode: string | null;
  /** Counters, since there is no database: "2026-12:4" is 4 used in that period. */
  plans?: string;
  restores?: string;
}

interface RawSubscription {
  id: string;
  livemode: boolean;
  status: string;
  customer: string;
  metadata?: Record<string, string> | null;
  items?: { data: { current_period_start?: number }[] };
}

function readSubscription(s: RawSubscription): Subscription {
  const ours = s.metadata?.product === PRODUCT;
  const paidUp = s.status === "active" || s.status === "trialing";
  // The period moves on at renewal even when the card fails, so this is the day it first failed.
  const renewed = s.items?.data[0]?.current_period_start ?? 0;
  const late = s.status === "past_due" && Date.now() / 1000 - renewed < LATE_PAYMENT_GRACE;
  return {
    id: `${s.livemode ? "live" : "test"}:${s.id}`,
    valid: ours && (paidUp || late),
    needsPayment: ours && ["past_due", "unpaid", "paused"].includes(s.status),
    customer: s.customer,
    restoreCode: s.metadata?.restore ?? null,
    plans: s.metadata?.plans,
    restores: s.metadata?.restores,
  };
}

/** The part of our id that Stripe knows, or null if it belongs to the other side (test or live). */
function stripeId(id: string): string | null {
  const [, side, sub] = /^(live|test):(sub_[A-Za-z0-9_]{5,200})$/.exec(id) ?? [];
  const live = liveKey();
  return sub && (live === null || live === (side === "live")) ? sub : null;
}
export const isOurSide = (id: string) => stripeId(id) !== null;

async function read<T>(path: string): Promise<T | null | Unreachable> {
  if (!stripeKey()) return "unreachable";
  try {
    const res = await call(path);
    if (res.status === 404) return null;
    return res.ok ? ((await res.json()) as T) : "unreachable";
  } catch {
    return "unreachable";
  }
}

/** null: Stripe has no such subscription. "unreachable": Stripe could not answer right now. */
export async function getSubscription(id: string): Promise<Subscription | null | Unreachable> {
  const sub = stripeId(id);
  if (!sub) return null;
  const found = await read<RawSubscription>(`subscriptions/${sub}`);
  return found && found !== "unreachable" ? readSubscription(found) : found;
}

export interface Checkout {
  paid: boolean;
  /** Hash of the nonce held by the browser that started it. */
  browser: string;
  plan: string;
  /** The payment page, while it is still waiting to be paid. */
  openUrl: string | null;
  subscription: Subscription | null;
}

export async function getCheckout(id: string): Promise<Checkout | null | Unreachable> {
  if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(id)) return null;
  const s = await read<{
    mode?: string;
    status?: string;
    payment_status?: string;
    url?: string | null;
    metadata?: Record<string, string> | null;
    subscription?: RawSubscription | null;
  }>(`checkout/sessions/${id}?expand[]=subscription`);
  if (!s || s === "unreachable") return s;
  const ours = s.mode === "subscription" && s.metadata?.product === PRODUCT;
  return {
    paid: ours && s.payment_status === "paid",
    browser: s.metadata?.browser ?? "",
    plan: s.metadata?.plan ?? "",
    openUrl: ours && s.status === "open" ? secureUrl(s.url) : null,
    subscription: ours && s.subscription ? readSubscription(s.subscription) : null,
  };
}

/** Closes a payment page, so it can no longer be paid. */
export async function closeCheckout(id: string): Promise<void> {
  await create(`checkout/sessions/${id}/expire`, {});
}

/** Stripe's own page for changing the card, seeing invoices and cancelling. */
export async function portalUrl(sub: Subscription, returnTo: string, cancel = false): Promise<string> {
  const form = { customer: sub.customer, return_url: returnTo };
  const raw = stripeId(sub.id);
  if (cancel && raw) {
    // Straight to the cancel step. Stripe refuses this when it is already cancelled; then show the whole portal.
    const res = await call("billing_portal/sessions", {
      ...form, "flow_data[type]": "subscription_cancel", "flow_data[subscription_cancel][subscription]": raw,
    });
    const url = res.ok ? secureUrl(((await res.json()) as { url?: string }).url) : null;
    if (url) return url;
  }
  const url = secureUrl((await create("billing_portal/sessions", form)).url);
  if (!url) throw new Error("Stripe returned no portal address");
  return url;
}

const BUSY_TRIES = 5;

/**
 * Uses up one of this month's plans or this year's restores; false when none are left. Requests can
 * arrive together and read the same count, so each number is claimed with an idempotency key: Stripe
 * lets one request use a key and marks the rest as repeats, which then try the next number.
 * "busy" means Stripe could not count it, so the caller decides whether to go ahead.
 */
export async function claim(sub: Subscription, what: "plans" | "restores"): Promise<boolean | "busy"> {
  const raw = stripeId(sub.id);
  if (!raw) return "busy";
  const max = what === "plans" ? MAX_PLANS : MAX_RESTORES;
  const period = new Date().toISOString().slice(0, what === "plans" ? 7 : 4);
  const [savedPeriod, saved] = (sub[what] ?? "").split(":");
  const used = savedPeriod === period ? Number(saved) || 0 : 0;
  let tries = 0;
  let unanswered = false;
  for (let n = used + 1; n <= max; n++) {
    try {
      const value = `${period}:${n}`;
      const res = await call(`subscriptions/${raw}`, { [`metadata[${what}]`]: value }, { "Idempotency-Key": `${raw}-${what}-${value}` });
      // The answer to our own request that got lost: the number is ours.
      if (unanswered && res.ok) return true;
      if (res.status === 409 || res.headers.get("idempotent-replayed") === "true") continue;
      if (res.ok) return true;
      // Many requests at once: Stripe has locked the subscription. Wait a little, then ask for the same number.
      if (res.status === 429 && ++tries < BUSY_TRIES) {
        await new Promise((r) => setTimeout(r, tries * 100 + Math.random() * 100));
        n--;
        continue;
      }
      console.error(`Could not save the count of ${what}: ${res.status}`);
    } catch {
      if (!unanswered) {
        unanswered = true;
        n--;
        continue;
      }
      console.error(`Could not save the count of ${what}`);
    }
    return "busy";
  }
  return false;
}

/** The subscription a restore code belongs to. New ones take up to a minute to be found. */
export async function findByRestoreCode(code: string): Promise<Subscription | null | Unreachable> {
  const query = `metadata["product"]:"${PRODUCT}" AND metadata["restore"]:"${code}"`;
  const found = await read<{ data?: RawSubscription[] }>(`subscriptions/search?limit=1&query=${encodeURIComponent(query)}`);
  if (!found || found === "unreachable") return "unreachable";
  const first = found.data?.[0];
  // Search can lag behind, so read the subscription itself for its status and counters.
  return first ? getSubscription(readSubscription(first).id) : null;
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
