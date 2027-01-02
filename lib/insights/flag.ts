import { demoSessionActive } from "@/lib/demoSession";
import { filmingSessionActive } from "@/lib/filming";
import { INSIGHTS_NOTICE } from "./notice";

/**
 * Visit counts, speed numbers and error reports. Off unless NEXT_PUBLIC_INSIGHTS_ENABLED is exactly "true" and Legal's
 * notice is in. Turn it on only after the Privacy Policy that describes it is live.
 */
export const insightsEnabled = (): boolean => process.env.NEXT_PUBLIC_INSIGHTS_ENABLED === "true" && INSIGHTS_NOTICE.text.trim().length > 0;

/** People whose browser says "don't share my data" are left out of all of it. */
export const optedOut = (): boolean =>
  typeof navigator !== "undefined" && (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;

/** The same signal as the server sees it. */
export const signalsOptOut = (headers: Pick<Headers, "get">): boolean => headers.get("sec-gpc")?.trim() === "1";

/** The team's demo and filming, which must never look like a visitor. */
export const isShow = (): boolean => demoSessionActive() || filmingSessionActive();
