/**
 * Visit counts, speed numbers and error reports. Off unless NEXT_PUBLIC_INSIGHTS_ENABLED is exactly "true".
 * Turn it on only after the Privacy Policy that describes it is live.
 */
export const insightsEnabled = (): boolean => process.env.NEXT_PUBLIC_INSIGHTS_ENABLED === "true";

/** People whose browser says "don't share my data" are left out of all of it. */
export const optedOut = (): boolean =>
  typeof navigator !== "undefined" && (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
