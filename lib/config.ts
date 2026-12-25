/** Working title. Rename the product here (and in public/manifest.json). */
export const APP_NAME = "Autopilot30";
export const APP_TAGLINE = "30-Day Lazy Fat-Loss Autopilot";
/** What the site says it charges. The Stripe prices must match: `npm run check:launch` compares them. */
export const PRICES = { yearly: 39.99, monthly: 12.99 } as const;
export type BillingPlan = keyof typeof PRICES;
export const DEFAULT_BILLING: BillingPlan = "yearly";
/** Old one-time price. Only the sales page still uses it; delete it once that shows PRICES. */
export const PRICE_USD = 24;
export const PLAN_DAYS = 30;

export const STORAGE_KEY = "autopilot30:v1";
export const STORAGE_VERSION = 1;
