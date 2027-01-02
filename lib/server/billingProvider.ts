import type { Account } from "./account";
import type { Store } from "@/lib/subscription";
import { siteUrl, stripeKey, testCheckout } from "./env";
import { cancelSubscriptions, currentSubscription, customerId, endBilling, portalUrl, resumeSubscription, type Subscription } from "./stripe";

/**
 * The one door between the app and whoever takes the payments. Settings, canceling, access and account deletion only
 * use this. docs/billing.md says how to plug in another processor.
 */
export interface BillingProvider {
  /** Its keys are set, so it can be asked and told things. */
  ready: () => boolean;
  /** The subscription as it is now, null when there never was one. */
  read: (account: Account) => Promise<Subscription | null | "unreachable">;
  /**
   * Stops all future charges. Paid time stays usable; when the last charge failed there is none, so it ends at once.
   * Returns how things stand afterwards. Safe to repeat. Throws when it didn't work.
   */
  cancel: (account: Account) => Promise<Subscription | null>;
  /** Takes back a cancel before the period is over. Throws when it didn't work. */
  resume: (account: Account) => Promise<Subscription | null>;
  /** An app store: only its own settings can cancel, so `cancel` and `resume` are never called. */
  store: Store | null;
  /** Whether deleting the account also stops the charges. App stores can't be told to. */
  endsWithAccount: boolean;
  /** Ends everything now, for an account that is being deleted. Throws unless all of it worked. */
  endNow: (account: Account) => Promise<void>;
  /** Its page for the card and invoices, if it has one. */
  managePage: ((account: Account) => Promise<string>) | null;
}

/** The status of pretend purchases (TEST_CHECKOUT). */
export const TEST_STATUS = "test";
const seconds = (iso: string | null) => (iso ? Math.floor(Date.parse(iso) / 1000) : null);

/** Stands in while there is no processor: TEST_CHECKOUT purchases, kept only in our own table. Never on Vercel. */
const pretend: BillingProvider = {
  ready: testCheckout,
  read: async (a) => ({
    id: `test_${a.user_id}`,
    status: TEST_STATUS,
    plan: a.plan_interval === "monthly" ? "monthly" : "yearly",
    periodStart: seconds(a.current_period_start),
    periodEnd: seconds(a.current_period_end),
    cancelsAt: seconds(a.cancels_at),
    cents: null,
    currency: null,
  }),
  cancel: async (a) => {
    const now = (await pretend.read(a)) as Subscription;
    return { ...now, cancelsAt: now.cancelsAt ?? now.periodEnd ?? Math.floor(Date.now() / 1000) };
  },
  resume: async (a) => ({ ...((await pretend.read(a)) as Subscription), cancelsAt: null }),
  store: null,
  endsWithAccount: true,
  endNow: async () => {},
  managePage: null,
};

const customer = (a: Account) => {
  const id = customerId(a);
  if (!id) throw new Error("This account has no customer");
  return id;
};
const stripe: BillingProvider = {
  ready: () => !!stripeKey(),
  read: (a) => currentSubscription(customer(a)),
  cancel: (a) => cancelSubscriptions(customer(a)),
  resume: (a) => resumeSubscription(customer(a)),
  store: null,
  endsWithAccount: true,
  endNow: (a) => endBilling(customer(a)),
  managePage: (a) => portalUrl(customer(a), `${siteUrl() ?? ""}/settings`),
};

const storeOnly = async (): Promise<never> => {
  throw new Error("Only the app store can change this subscription");
};
/** Bought in an app store. We only hold a copy of what the store told us. */
const appStore = (store: Store): BillingProvider => ({
  ready: () => false,
  read: async () => "unreachable",
  cancel: storeOnly,
  resume: storeOnly,
  store,
  endsWithAccount: false,
  endNow: storeOnly,
  managePage: null,
});

/** Who takes this account's payments, or null when nobody ever did. */
export function billingProvider(account: Account): BillingProvider | null {
  if (account.billing_provider) return appStore(account.billing_provider);
  if (account.status === TEST_STATUS) return testCheckout() ? pretend : null;
  return customerId(account) ? stripe : null;
}
