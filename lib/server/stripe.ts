import { createHmac, timingSafeEqual } from "node:crypto";
import { APP_NAME, PRICE_USD } from "../config";
import { purchaseMatchesKey, stripeKey, stripePriceId } from "./env";

/** The few Stripe calls the app needs, over plain HTTPS. */
const API = "https://api.stripe.com/v1/checkout/sessions";
const PRODUCT = "autopilot30";
/** New plans one purchase can make. Far more than one person needs, too few to share around. */
export const MAX_PLANS = 30;

async function call(url: string, init: RequestInit = {}): Promise<Response> {
  return fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${stripeKey()}`, ...init.headers },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
}

/** Creates a hosted checkout page and returns its address and id. */
export async function createCheckout(site: string, nonceHash: string): Promise<{ url: string; id: string }> {
  const price = stripePriceId();
  const body = new URLSearchParams({
    mode: "payment",
    // Cards and wallets settle at once, so the return page can trust "paid".
    "payment_method_types[0]": "card",
    "line_items[0][quantity]": "1",
    ...(price
      ? { "line_items[0][price]": price }
      : {
          "line_items[0][price_data][currency]": "usd",
          "line_items[0][price_data][unit_amount]": String(PRICE_USD * 100),
          "line_items[0][price_data][product_data][name]": APP_NAME,
        }),
    "metadata[product]": PRODUCT,
    "metadata[browser]": nonceHash,
    success_url: `${site}/api/checkout/return?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${site}/#price`,
  });
  const res = await call(API, {
    method: "POST",
    body,
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
  if (!res.ok) throw new Error(`Stripe refused the checkout: ${res.status}`);
  const { url, id } = (await res.json()) as { url?: string; id?: string };
  if (!url || !id || new URL(url).protocol !== "https:") throw new Error("Stripe returned no checkout address");
  return { url, id };
}

export interface Purchase {
  valid: boolean;
  /** Hash of the nonce held by the browser that paid. */
  browser: string;
  /** Where the number of plans made is kept, since there is no database. */
  paymentId: string | null;
  plansMade: number;
}

interface Session {
  mode?: string;
  payment_status?: string;
  metadata?: Record<string, string> | null;
  payment_intent?: { id?: string; metadata?: Record<string, string>; latest_charge?: { refunded?: boolean; disputed?: boolean } | null } | null;
}

/** null: Stripe has no such purchase. "unreachable": Stripe could not answer right now. */
export async function getPurchase(id: string): Promise<Purchase | null | "unreachable"> {
  if (!/^cs_[A-Za-z0-9_]{10,200}$/.test(id) || !purchaseMatchesKey(id)) return null;
  if (!stripeKey()) return "unreachable";
  try {
    const res = await call(`${API}/${id}?expand[]=payment_intent.latest_charge`);
    if (res.status === 404 || res.status === 400) return null;
    if (!res.ok) return "unreachable";
    const s = (await res.json()) as Session;
    const charge = s.payment_intent?.latest_charge;
    return {
      valid:
        s.mode === "payment" &&
        s.payment_status === "paid" &&
        s.metadata?.product === PRODUCT &&
        !charge?.refunded &&
        !charge?.disputed,
      browser: s.metadata?.browser ?? "",
      paymentId: s.payment_intent?.id ?? null,
      plansMade: Number(s.payment_intent?.metadata?.plans) || 0,
    };
  } catch {
    return "unreachable";
  }
}

/**
 * Uses up one of a purchase's plans; false when none are left. Requests can arrive together and
 * read the same count, so each number is claimed with an idempotency key: Stripe lets one
 * request use a key and marks the rest as repeats, which then try the next number.
 */
export async function claimPlan(paymentId: string, plansMade: number): Promise<boolean> {
  for (let n = plansMade + 1; n <= MAX_PLANS; n++) {
    try {
      const res = await call(`https://api.stripe.com/v1/payment_intents/${paymentId}`, {
        method: "POST",
        body: new URLSearchParams({ "metadata[plans]": String(n) }),
        headers: { "Content-Type": "application/x-www-form-urlencoded", "Idempotency-Key": `${paymentId}-plan-${n}` },
      });
      const taken = res.status === 409 || res.headers.get("idempotent-replayed") === "true";
      if (taken) continue;
      if (!res.ok) console.error(`Could not save the plan count: ${res.status}`);
    } catch {
      console.error("Could not save the plan count");
    }
    return true; // a fault at Stripe is not the customer's problem
  }
  return false;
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
