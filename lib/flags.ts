/**
 * Stripe paywall. Off unless NEXT_PUBLIC_PAYWALL_ENABLED is exactly "true".
 * Read on every call so tests can stub the env, and so a missing value stays free.
 */
export function isPaywallEnabled(): boolean {
  return process.env.NEXT_PUBLIC_PAYWALL_ENABLED === "true";
}

/** Same switch as isPaywallEnabled(), for call sites that prefer a constant name. */
export const PAYWALL_ENABLED = isPaywallEnabled();
