import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { accessSecret, previousAccessSecret, purchaseMatchesKey, testCheckout } from "./env";
import { claim, findByRestoreCode, getPurchase, MAX_PLANS } from "./stripe";

/**
 * Who has paid. Stripe holds the record; the browser holds a signed, HttpOnly cookie naming
 * the purchase. The cookie is re-checked with Stripe hourly, so refunds end access.
 */
export const ACCESS_COOKIE = "__Host-ap30_access";
export const CHECKOUT_COOKIE = "__Host-ap30_checkout";

const DAY = 86_400;
const RECHECK_AFTER = 3_600;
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
  if (!purchaseMatchesKey(token.purchase)) return { paid: false };

  const age = now() - token.checkedAt;
  if (age < RECHECK_AFTER) return { paid: true, purchase: token.purchase };
  const purchase = await getPurchase(token.purchase);
  if (purchase === "unreachable") return { paid: age < GRACE, purchase: token.purchase };
  if (!purchase?.valid) return { paid: false };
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
  if (id === TEST_PURCHASE) {
    if (!testCheckout()) return "unpaid";
  } else {
    const purchase = await getPurchase(id);
    if (purchase === "unreachable") return "retry";
    if (!purchase?.valid || !sameText(purchase.browser, hashNonce(nonce))) return "unpaid";
  }
  const token = issueToken(id);
  return token ? { token } : "retry";
}

/** Whether a purchase can still make plans. If not, its owner may buy again. */
export async function canMakePlans(id: string): Promise<boolean> {
  if (id === TEST_PURCHASE) return testCheckout();
  const purchase = await getPurchase(id);
  return purchase === "unreachable" || (!!purchase?.valid && purchase.plansMade < MAX_PLANS);
}

/** The payment page this browser already opened, if it is still waiting to be paid. */
export async function openCheckout(id: string, nonce: string): Promise<string | null> {
  const purchase = await getPurchase(id);
  return purchase && purchase !== "unreachable" && sameText(purchase.browser, hashNonce(nonce)) ? purchase.openUrl : null;
}

/** Opens a purchase on another device. */
export async function restore(code: string): Promise<{ token: string } | "unknown" | "full" | "retry"> {
  if (testCheckout()) {
    const token = code === TEST_RESTORE_CODE && issueToken(TEST_PURCHASE);
    return token ? { token } : "unknown";
  }
  const id = await findByRestoreCode(code);
  if (id === "unreachable") return "retry";
  const purchase = id ? await getPurchase(id) : null;
  if (purchase === "unreachable") return "retry";
  if (!id || !purchase?.valid || !purchase.paymentId || !sameText(purchase.restoreCode ?? "", code)) return "unknown";
  const claimed = await claim(purchase.paymentId, "restores", purchase.restores);
  if (claimed === "busy") return "retry";
  if (!claimed) return "full";
  const token = issueToken(id);
  return token ? { token } : "retry";
}

/** The buyer's own restore code, or null for anyone else and while Stripe is down. */
export async function restoreCodeFor(cookie: string | undefined): Promise<string | null> {
  const { paid, purchase: id } = await checkAccess(cookie);
  if (!paid || !id) return null;
  if (id === TEST_PURCHASE) return TEST_RESTORE_CODE;
  const purchase = await getPurchase(id);
  return purchase && purchase !== "unreachable" && purchase.valid ? purchase.restoreCode : null;
}

export const cookieOptions = (maxAge: number) =>
  ({ httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge }) as const;
