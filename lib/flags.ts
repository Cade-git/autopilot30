/**
 * Stripe paywall. Off unless NEXT_PUBLIC_PAYWALL_ENABLED is exactly "true".
 * Read on every call so tests can stub the env, and so a missing value stays free.
 */
export function isPaywallEnabled(): boolean {
  return process.env.NEXT_PUBLIC_PAYWALL_ENABLED === "true";
}

/** Same switch as isPaywallEnabled(), for call sites that prefer a constant name. */
export const PAYWALL_ENABLED = isPaywallEnabled();

/**
 * Public reviews, testimonials, and featured ratings. Off unless NEXT_PUBLIC_SHOW_REVIEWS is exactly "true".
 * The in-app review prompt that writes app_reviews is unchanged.
 */
export function isShowReviewsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_SHOW_REVIEWS === "true";
}

/**
 * Keeps the four tab screens alive and lets a sideways swipe move between them.
 * On unless NEXT_PUBLIC_TAB_PAGER is exactly "false": the switch-off if it misbehaves on a real phone.
 */
export function isTabPagerEnabled(): boolean {
  return process.env.NEXT_PUBLIC_TAB_PAGER !== "false";
}
