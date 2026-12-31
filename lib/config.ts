/** Official brand. Also update public/manifest.json when renaming. */
export const APP_NAME = "EasyLean";
export const APP_TAGLINE = "30 days of meals, planned for you";
export const SITE_DESCRIPTION = `${APP_NAME} plans 30 days of meals for your goal, with the grocery list written for you. No food diary. No gym required.`;
export const SITE_URL = "https://easylean.app";
export const SUPPORT_EMAIL = "support@easylean.app";
/** What the site says it charges. The Stripe prices must match: `npm run check:launch` compares them. */
export const PRICES = { yearly: 39.99, monthly: 12.99 } as const;
export type BillingPlan = keyof typeof PRICES;
export const DEFAULT_BILLING: BillingPlan = "yearly";
/** Old one-time price. Kept so older launch checks and imports still resolve. */
export const PRICE_USD = 24;
export const PLAN_DAYS = 30;
/** Who may use the app. The quiz and the server refuse any other age, so every page must say the same. */
export const ELIGIBILITY_NOTE = "For adults 18 and older";
/** Typo sanity cap. Eligibility is 18+; an age above this is invalid input, not an eligibility block. */
export const MAX_PLAUSIBLE_AGE = 120;

export const STORAGE_KEY = "autopilot30:v1";
/** The meal library on this device, so plans open without a connection. */
export const LIBRARY_KEY = "autopilot30:library";
export const STORAGE_VERSION = 1;

/** Where the shopper was in the list (components/groceries/listMemory.ts), for this browser session. */
export const LIST_MEMORY_KEY = "easylean:grocery-list";
