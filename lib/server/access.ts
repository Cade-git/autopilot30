import { currentAccount, updateAccount } from "./account";
import type { Account } from "./account";
import { testCheckout } from "./env";
import { currentSubscription, stripeId, UNPAID } from "./stripe";

/**
 * Who has paid. The account holds a copy of what Stripe says about its subscription. Webhooks
 * refresh the copy at once, and it is read again when it gets old, so a missed webhook heals itself.
 */
const RECHECK_AFTER = 5 * 60_000;
const RECHECK_UNPAID_AFTER = 30_000;
/** How long to trust the copy while Stripe cannot be reached. */
const TRUST = 7 * 86_400_000;
/** After a failed renewal, how long access lasts while Stripe retries the card. */
const LATE_PAYMENT_GRACE = 7 * 86_400_000;
/** The status of pretend purchases (TEST_CHECKOUT). */
export const TEST_STATUS = "test";

export function isPaid(a: Account): boolean {
  if (a.subscription_status === TEST_STATUS) return testCheckout();
  if (!stripeId(a.subscription) || Date.now() - Date.parse(a.billing_checked_at ?? "") > TRUST) return false;
  if (a.subscription_status === "active" || a.subscription_status === "trialing") return true;
  // The period moves on at renewal even when the card fails, so it starts on the day the card first failed.
  return a.subscription_status === "past_due" && Date.now() - Date.parse(a.period_start ?? "") < LATE_PAYMENT_GRACE;
}
export const needsCard = (a: Account) => !!stripeId(a.subscription) && UNPAID.includes(a.subscription_status ?? "");

const iso = (seconds: number | null) => (seconds === null ? null : new Date(seconds * 1000).toISOString());

/** Copies the subscription from Stripe to the account. Order and repeats don't matter: it always reads the present. */
export async function refreshBilling(account: Account): Promise<Account | "unreachable"> {
  const customer = stripeId(account.stripe_customer);
  if (!customer) return account;
  const sub = await currentSubscription(customer);
  if (sub === "unreachable") return "unreachable";
  try {
    const saved = await updateAccount(account.id, {
      subscription: sub && `${account.stripe_customer!.split(":")[0]}:${sub.id}`,
      subscription_status: sub?.status ?? null,
      billing_plan: sub?.plan ?? null,
      period_start: iso(sub?.periodStart ?? null),
      period_end: iso(sub?.periodEnd ?? null),
      cancels_at: iso(sub?.cancelsAt ?? null),
      billing_checked_at: new Date().toISOString(),
    });
    return saved ?? "unreachable";
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not save the subscription");
    return "unreachable";
  }
}

export interface Access {
  account: Account | null;
  paid: boolean;
}

/** "unreachable" means the database is down, so nobody can tell. */
export async function checkAccess(): Promise<Access | "unreachable"> {
  let account = await currentAccount();
  if (account === "unreachable") return account;
  if (!account) return { account: null, paid: false };
  const age = Date.now() - Date.parse(account.billing_checked_at ?? "1970-01-01");
  if (stripeId(account.stripe_customer) && age > (isPaid(account) ? RECHECK_AFTER : RECHECK_UNPAID_AFTER)) {
    const fresh = await refreshBilling(account);
    if (fresh !== "unreachable") account = fresh;
  }
  return { account, paid: isPaid(account) };
}
