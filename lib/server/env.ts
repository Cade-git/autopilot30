import type { BillingPlan } from "../config";

/** Server settings. Anything missing switches the feature off, never the check. */
const text = (name: string) => process.env[name]?.trim() || null;

/** Test keys accept Stripe's public test cards, so they are refused on the live site. */
export function stripeKey(): string | null {
  const key = text("STRIPE_SECRET_KEY");
  return key && process.env.VERCEL_ENV === "production" && isTestKey(key) ? null : key;
}
const isTestKey = (key: string) => /^[a-z]+_test_/.test(key);

/** Whether the key works on Stripe's live side. Null without a key. */
export function liveKey(): boolean | null {
  const key = stripeKey();
  return key ? !isTestKey(key) : null;
}

export const stripePriceId = (plan: BillingPlan) => text(plan === "yearly" ? "STRIPE_PRICE_YEARLY" : "STRIPE_PRICE_MONTHLY");
export const webhookSecret = () => text("STRIPE_WEBHOOK_SECRET");

/** Accounts and saved plans. The secret key opens everything, so it must never get a NEXT_PUBLIC_ name. */
export function supabaseUrl(): string | null {
  try {
    const url = text("SUPABASE_URL");
    return url ? new URL(url).origin : null;
  } catch {
    return null;
  }
}
export const supabaseKey = () => text("SUPABASE_SECRET_KEY") ?? text("SUPABASE_SERVICE_ROLE_KEY");
/** Without all three nobody could sign in. */
export const accountsReady = () => !!supabaseUrl() && !!supabaseKey() && !!accessSecret();

/** Signs the sign-in cookie. Short secrets are refused because they can be guessed. */
export function accessSecret(): string | null {
  const secret = text("ACCESS_SECRET");
  return secret && secret.length >= 32 ? secret : null;
}

/** Set to the old secret while changing ACCESS_SECRET, so people stay signed in. Never keep a leaked one here. */
export function previousAccessSecret(): string | null {
  const secret = text("ACCESS_SECRET_PREVIOUS");
  return secret && secret.length >= 32 ? secret : null;
}

/** Pretend purchases for local testing. Impossible on Vercel or once Stripe is connected. */
export const testCheckout = () => process.env.TEST_CHECKOUT === "true" && !process.env.VERCEL && !text("STRIPE_SECRET_KEY");

/** Name of the header in which the host itself writes the visitor's address. */
export const clientIpHeader = () => text("CLIENT_IP_HEADER") ?? (process.env.VERCEL ? "x-real-ip" : null);

/** Our own address. Never read from the request, whose Host header the visitor controls. */
export function siteUrl(): string | null {
  const vercel = text("VERCEL_PROJECT_PRODUCTION_URL");
  const raw = text("SITE_URL") ?? (vercel && `https://${vercel}`);
  try {
    return raw ? new URL(raw).origin : null;
  } catch {
    return null;
  }
}
