/** Exact clickwrap sentence shown at sign-up and again before checkout. */
export const CLICKWRAP_AGREEMENT =
  "I am at least 18 years old and agree to the Terms of Service and Privacy Policy, and understand EasyLean is general wellness guidance—not medical advice—and individual weight-loss results are not guaranteed.";

export const REFUND_PROMISE = "Cancel anytime online · Easy refunds (support@easylean.app)";

export const SIGN_IN_PATH = "/signin";
export const SIGN_UP_PATH = "/signin?mode=signup";
/** Public Get Started opens the quiz first, then the Day-1 preview and sign-up or paywall. */
export const GET_STARTED_PATH = "/onboarding";

/** Continue, sign-up, and checkout stay blocked until the box is checked. */
export function clickwrapReady(agreed: boolean): boolean {
  return agreed === true;
}
