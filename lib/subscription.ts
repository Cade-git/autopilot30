import { PRICES, SUPPORT_EMAIL, type BillingPlan } from "./config";

export type Store = "apple" | "google";
/** Each store's own page for its customers' subscriptions. */
export const STORES: Record<Store, { name: string; url: string }> = {
  apple: { name: "Apple", url: "https://apps.apple.com/account/subscriptions" },
  google: { name: "Google Play", url: "https://play.google.com/store/account/subscriptions" },
};

/** What the Subscription card needs to know. Nothing in here names a payment processor. */
export type SubscriptionView =
  | { kind: "free"; /** They had a paid subscription that is over. */ ended: boolean }
  | {
      kind: "paid";
      plan: BillingPlan | null;
      /** "$39.99 a year", or null when the processor didn't say and we don't know the plan. */
      price: string | null;
      /** ISO. The next charge, unless it was canceled. */
      renewsOn: string | null;
      /** ISO. Set once it is canceled: access lasts until then. */
      endsOn: string | null;
      /** The last charge didn't go through, so canceling ends it right away. */
      paymentFailed: boolean;
      /** False while the processor isn't connected: then support has to do it. */
      canChange: boolean;
      /** There is a page for the card and invoices. */
      canManage: boolean;
      /** Bought in an app store, so only that store can cancel it. */
      store: Store | null;
      /** False for a store that keeps charging after the account is gone. */
      endsWithAccount: boolean;
    };
export type PaidSubscription = Extract<SubscriptionView, { kind: "paid" }>;

export const PLAN_NAME: Record<BillingPlan, string> = { yearly: "Yearly plan", monthly: "Monthly plan" };
export const planName = (s: PaidSubscription) => (s.plan ? PLAN_NAME[s.plan] : "Paid plan");

const per = (plan: BillingPlan) => (plan === "yearly" ? "a year" : "a month");

/** What they really pay when the processor says so, otherwise today's price of that plan. */
export function priceText(plan: BillingPlan | null, cents: number | null = null, currency = "usd"): string | null {
  if (!plan) return null;
  const amount = cents === null ? PRICES[plan] : cents / 100;
  return `${amount.toLocaleString("en-US", { style: "currency", currency: cents === null ? "usd" : currency })} ${per(plan)}`;
}

/** In the reader's own time zone, so "until March 3" is right where they live. The server has to be told which one that is. */
export const longDate = (iso: string, timeZone?: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone });

export const FREE_PLAN = "You're on the free plan. There's nothing to cancel.";

/** The date row of the Subscription card. */
export function dateRow(s: PaidSubscription): [label: string, value: string] | null {
  if (s.endsOn) return ["Ends on", longDate(s.endsOn)];
  if (s.paymentFailed) return ["Last payment", "Failed"];
  return s.renewsOn ? ["Renews on", longDate(s.renewsOn)] : null;
}

/** The one confirm screen before canceling. */
export function cancelText(s: PaidSubscription): string {
  if (s.paymentFailed) return "Your last payment failed, so your subscription ends now. You won't be charged again.";
  return s.renewsOn ? `You'll keep access until ${longDate(s.renewsOn)}. You won't be charged again.` : "You'll keep access until the end of the period you paid for. You won't be charged again.";
}

/** Resubscribing means paying again, so it says what and when. */
export function resubscribeText(s: PaidSubscription): string {
  const when = s.endsOn ? ` on ${longDate(s.endsOn)}` : "";
  return `Your ${planName(s).toLowerCase()} will renew${when}${s.price ? ` for ${s.price}` : ""} and keep renewing until you cancel.`;
}

/** The sentence about money in the delete-account sheet. `null` means we couldn't find out. */
export function deleteWarning(s: SubscriptionView | null): string {
  if (!s) return " If you have a paid subscription, cancel it first or write to us, so you aren't charged again.";
  if (s.kind === "free") return "";
  if (s.store || !s.endsWithAccount) {
    const where = s.store ? ` in ${STORES[s.store].name}'s subscription settings` : "";
    return s.endsOn ? "" : ` Deleting your account doesn't cancel your subscription. Cancel it${where} first, or you'll keep being charged.`;
  }
  if (!s.canChange) return ` We can't end your subscription from here right now. Write to ${SUPPORT_EMAIL} first.`;
  return s.paymentFailed ? " Your subscription ends now." : " Your subscription ends now, and the time you've paid for is lost.";
}
