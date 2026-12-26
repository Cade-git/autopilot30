import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { accessSecret, previousAccessSecret, testCheckout } from "./env";
import { claim, findByRestoreCode, getCheckout, getSubscription, isOurSide } from "./stripe";
import type { Checkout, Subscription } from "./stripe";

/**
 * Who has paid. Stripe holds the record; the browser holds a signed, HttpOnly cookie naming
 * the subscription. It is re-checked with Stripe every few minutes, so when a subscription ends, so
 * does access. Webhooks are not needed for that, so a missed one cannot lock anybody out.
 */
export const ACCESS_COOKIE = "__Host-ap30_access";
export const CHECKOUT_COOKIE = "__Host-ap30_checkout";

const DAY = 86_400;
const RECHECK_AFTER = 300;
/** How long to trust a purchase while Stripe cannot be reached. */
const GRACE = 7 * DAY;
export const ACCESS_MAX_AGE = 400 * DAY; // the longest browsers allow
export const CHECKOUT_MAX_AGE = 30 * DAY;

export const TEST_PURCHASE = "test";
const TEST_RESTORE_CODE = "TEST".repeat(5);

interface Token {
  purchase: string;
  checkedAt: number;
}

const now = () => Math.floor(Date.now() / 1000);
const sign = (body: string, secret: string) => createHmac("sha256", secret).update(`access:${body}`).digest();

export function issueToken(purchase: string, checkedAt = now()): string | null {
  const secret = accessSecret();
  if (!secret) return null;
  const body = Buffer.from(JSON.stringify({ purchase, checkedAt })).toString("base64url");
  return `${body}.${sign(body, secret).toString("base64url")}`;
}

function readToken(value: string | undefined): Token | null {
  const secret = accessSecret();
  if (!secret || !value || value.length > 1000) return null;
  const [body, mac, extra] = value.split(".");
  if (!body || !mac || extra !== undefined) return null;
  const given = Buffer.from(mac, "base64url");
  const signedWith = (key: string | null) => {
    if (!key) return false;
    const expected = sign(body, key);
    return given.length === expected.length && timingSafeEqual(given, expected);
  };
  if (!signedWith(secret) && !signedWith(previousAccessSecret())) return null;
  try {
    const t = JSON.parse(Buffer.from(body, "base64url").toString()) as Partial<Token>;
    return typeof t.purchase === "string" && typeof t.checkedAt === "number" ? (t as Token) : null;
  } catch {
    return null;
  }
}

export interface Access {
  paid: boolean;
  purchase?: string;
  /** Set when the cookie should be replaced with a freshly checked one. */
  renewed?: string;
}

export async function checkAccess(cookie: string | undefined): Promise<Access> {
  const token = readToken(cookie);
  if (!token) return { paid: false };
  if (token.purchase === TEST_PURCHASE) return { paid: testCheckout(), purchase: TEST_PURCHASE };
  if (!isOurSide(token.purchase)) return { paid: false };

  const age = now() - token.checkedAt;
  if (age < RECHECK_AFTER) return { paid: true, purchase: token.purchase };
  const sub = await getSubscription(token.purchase);
  if (sub === "unreachable") return { paid: age < GRACE, purchase: token.purchase };
  if (!sub?.valid) return { paid: false };
  return { paid: true, purchase: token.purchase, renewed: issueToken(token.purchase) ?? undefined };
}

/**
 * Ties a checkout to the browser that started it, so a shared return link unlocks nothing.
 * The cookie also remembers the last checkout, for buyers who never made it back from Stripe.
 */
export const newNonce = () => randomBytes(32).toString("base64url");
export const isNonce = (v: string | undefined): v is string => !!v && /^[\w-]{43}$/.test(v);
export function readCheckout(cookie: string | undefined): { nonce: string; id: string } | null {
  const [nonce, id = ""] = (cookie ?? "").split(".");
  return isNonce(nonce) ? { nonce, id } : null;
}
export const hashNonce = (nonce: string) => createHash("sha256").update(nonce).digest("hex");

export function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Gives this browser its access token if it made this purchase and paid. */
export async function redeem(id: string, nonce: string): Promise<{ token: string } | "unpaid" | "retry"> {
  if (id !== TEST_PURCHASE) {
    const checkout = await getCheckout(id);
    return checkout === "unreachable" ? "retry" : redeemCheckout(checkout, nonce);
  }
  const token = testCheckout() && issueToken(TEST_PURCHASE);
  return token ? { token } : "unpaid";
}
export function redeemCheckout(checkout: Checkout | null, nonce: string): { token: string } | "unpaid" | "retry" {
  if (!checkout?.paid || !checkout.subscription?.valid || !sameText(checkout.browser, hashNonce(nonce))) return "unpaid";
  const token = issueToken(checkout.subscription.id);
  return token ? { token } : "retry";
}

/** The subscription this browser holds, paid up or not, so its owner can always manage it. */
export async function ownedSubscription(cookie: string | undefined): Promise<Subscription | null | "unreachable"> {
  const token = readToken(cookie);
  return token && token.purchase !== TEST_PURCHASE ? getSubscription(token.purchase) : null;
}

/** Opens a subscription on another device. */
export async function restore(code: string): Promise<{ token: string } | "unknown" | "full" | "retry"> {
  if (testCheckout()) {
    const token = code === TEST_RESTORE_CODE && issueToken(TEST_PURCHASE);
    return token ? { token } : "unknown";
  }
  const sub = await findByRestoreCode(code);
  if (sub === "unreachable") return "retry";
  if (!sub?.valid || !sameText(sub.restoreCode ?? "", code)) return "unknown";
  const claimed = await claim(sub, "restores");
  if (claimed === "busy") return "retry";
  if (!claimed) return "full";
  const token = issueToken(sub.id);
  return token ? { token } : "retry";
}

/** The buyer's own restore code, or null for anyone else and while Stripe is down. */
export async function restoreCodeFor(cookie: string | undefined): Promise<string | null> {
  if ((await checkAccess(cookie)).purchase === TEST_PURCHASE) return testCheckout() ? TEST_RESTORE_CODE : null;
  const sub = await ownedSubscription(cookie);
  return sub && sub !== "unreachable" && sub.valid ? sub.restoreCode : null;
}

export const cookieOptions = (maxAge: number) =>
  ({ httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge }) as const;
