import { isPaywallEnabled } from "@/lib/flags";
import { currentSession, updateAccount } from "./account";
import type { Account } from "./account";
import { testCheckout } from "./env";
import { currentSubscription, customerId, subscriptionId, UNPAID } from "./stripe";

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
  if (a.status === TEST_STATUS) return testCheckout();
  if (!subscriptionId(a) || Date.now() - Date.parse(a.checked_at ?? "") > TRUST) return false;
  if (a.status === "active" || a.status === "trialing") return true;
  // The period moves on at renewal even when the card fails, so it starts on the day the card first failed.
  return a.status === "past_due" && Date.now() - Date.parse(a.current_period_start ?? "") < LATE_PAYMENT_GRACE;
}
export const needsCard = (a: Account) => !!subscriptionId(a) && UNPAID.includes(a.status ?? "");

/**
 * Who may use the signed-in app. Authentication is unchanged: no account means no access.
 * With the paywall off, any signed-in account is enough. With it on, Stripe still decides.
 */
export function hasAppAccess(account: Account | null): boolean {
  if (!account) return false;
  return !isPaywallEnabled() || isPaid(account);
}

const iso = (seconds: number | null) => (seconds === null ? null : new Date(seconds * 1000).toISOString());

/** Copies the subscription from Stripe to the account. Order and repeats don't matter: it always reads the present. */
export async function refreshBilling(account: Account): Promise<Account | "unreachable"> {
  const customer = customerId(account);
  if (!customer) return account;
  const sub = await currentSubscription(customer);
  if (sub === "unreachable") return "unreachable";
  try {
    const saved = await updateAccount(account.user_id, {
      stripe_subscription_id: sub?.id ?? null,
      status: sub?.status ?? null,
      plan_interval: sub?.plan ?? null,
      current_period_start: iso(sub?.periodStart ?? null),
      current_period_end: iso(sub?.periodEnd ?? null),
      cancels_at: iso(sub?.cancelsAt ?? null),
      checked_at: new Date().toISOString(),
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
  /** For reading and saving their data, see asPerson. */
  token: string | null;
}

/** "unreachable" means the database is down, so nobody can tell. */
export async function checkAccess(): Promise<Access | "unreachable"> {
  const session = await currentSession();
  if (session === "unreachable") return session;
  if (!session) return { account: null, paid: false, token: null };
  let { account } = session;
  const age = Date.now() - Date.parse(account.checked_at ?? "1970-01-01");
  // Free launch does not need Stripe. Keep the copy fresh only while the paywall is on.
  if (isPaywallEnabled() && customerId(account) && age > (isPaid(account) ? RECHECK_AFTER : RECHECK_UNPAID_AFTER)) {
    const fresh = await refreshBilling(account);
    if (fresh !== "unreachable") account = fresh;
  }
  return { account, paid: hasAppAccess(account), token: session.token };
}
