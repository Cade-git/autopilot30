import { createHmac, timingSafeEqual } from "node:crypto";
import { APP_NAME, PRICE_USD } from "../config";
import { newRestoreCode, showRestoreCode } from "./restoreCode";
import { purchaseMatchesKey, stripeKey, stripePriceId } from "./env";

/** The few Stripe calls the app needs, over plain HTTPS. */
const STRIPE = "https://api.stripe.com/v1";
const API = `${STRIPE}/checkout/sessions`;
const PRODUCT = "autopilot30";
/** New plans one purchase can make. Far more than one person needs, too few to share around. */
export const MAX_PLANS = 30;
/** Times one restore code can open the purchase on another device. */
export const MAX_RESTORES = 10;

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
  const code = newRestoreCode();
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
    "payment_intent_data[metadata][product]": PRODUCT,
    "payment_intent_data[metadata][restore]": code,
    // Stripe prints this on the emailed receipt.
    "payment_intent_data[description]": `${APP_NAME}. To use it on another device, open ${site}/restore and enter ${showRestoreCode(code)}`,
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
  restores: number;
  restoreCode: string | null;
  /** The payment page, while it is still waiting to be paid. */
  openUrl: string | null;
}

interface Session {
  status?: string;
  url?: string | null;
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
    if (res.status === 404) return null;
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
      restores: Number(s.payment_intent?.metadata?.restores) || 0,
      restoreCode: s.payment_intent?.metadata?.restore ?? null,
      openUrl: s.status === "open" && s.url?.startsWith("https://") ? s.url : null,
    };
  } catch {
    return "unreachable";
  }
}

const BUSY_TRIES = 5;

/**
 * Uses up one of a purchase's plans or restores; false when none are left. Requests can arrive
 * together and read the same count, so each number is claimed with an idempotency key: Stripe lets
 * one request use a key and marks the rest as repeats, which then try the next number.
 * "busy" means Stripe could not count it, so the caller decides whether to go ahead.
 */
export async function claim(paymentId: string, what: "plans" | "restores", used: number): Promise<boolean | "busy"> {
  const max = what === "plans" ? MAX_PLANS : MAX_RESTORES;
  let tries = 0;
  for (let n = used + 1; n <= max; n++) {
    try {
      const res = await call(`${STRIPE}/payment_intents/${paymentId}`, {
        method: "POST",
        body: new URLSearchParams({ [`metadata[${what}]`]: String(n) }),
        headers: { "Content-Type": "application/x-www-form-urlencoded", "Idempotency-Key": `${paymentId}-${what}-${n}` },
      });
      if (res.status === 409 || res.headers.get("idempotent-replayed") === "true") continue;
      if (res.ok) return true;
      // Many requests at once: Stripe has locked the payment. Wait a little, then ask for the same number.
      if (res.status === 429 && ++tries < BUSY_TRIES) {
        await new Promise((r) => setTimeout(r, tries * 100 + Math.random() * 100));
        n--;
        continue;
      }
      console.error(`Could not save the count of ${what}: ${res.status}`);
    } catch {
      console.error(`Could not save the count of ${what}`);
    }
    return "busy";
  }
  return false;
}

/** The checkout behind a restore code. New payments take up to a minute to be found. */
export async function findByRestoreCode(code: string): Promise<string | null | "unreachable"> {
  if (!stripeKey()) return "unreachable";
  try {
    const query = `metadata["product"]:"${PRODUCT}" AND metadata["restore"]:"${code}"`;
    const found = await call(`${STRIPE}/payment_intents/search?limit=1&query=${encodeURIComponent(query)}`);
    if (!found.ok) return "unreachable";
    const payment = ((await found.json()) as { data?: { id: string }[] }).data?.[0]?.id;
    if (!payment) return null;
    const sessions = await call(`${API}?limit=1&payment_intent=${encodeURIComponent(payment)}`);
    if (!sessions.ok) return "unreachable";
    return ((await sessions.json()) as { data?: { id: string }[] }).data?.[0]?.id ?? null;
  } catch {
    return "unreachable";
  }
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
