import type { BillingPlan } from "@/lib/config";
import { priceText, type SubscriptionView } from "@/lib/subscription";
import { billingFields, hasEnded, hasSubscription, needsCard, saveBilling, TEST_STATUS } from "./access";
import type { Account } from "./account";
import { billingProvider, type BillingProvider } from "./billingProvider";
import { testCheckout } from "./env";
import { cancellationEmail, sendCancellationEmail } from "./email";
import { overLimit } from "./request";
import { RUNNING, type Subscription } from "./stripe";

/** It can still charge them or give them access, whether or not the paywall is on. */
export function isRunning(a: Account): boolean {
  if (hasEnded(a)) return false;
  return a.status === TEST_STATUS ? testCheckout() : hasSubscription(a) && RUNNING.includes(a.status ?? "");
}

const utc = (date: string | null) => date && new Date(date).toISOString();

export function viewOf(a: Account, provider: BillingProvider | null, live: Subscription | null = null): SubscriptionView {
  if (!isRunning(a)) return { kind: "free", ended: !!a.plan_interval };
  const plan = a.plan_interval as BillingPlan | null;
  return {
    kind: "paid",
    plan,
    // A store sets its own price, so we don't guess it.
    price: provider?.store ? null : priceText(plan, live?.cents ?? null, live?.currency ?? undefined),
    renewsOn: a.cancels_at ? null : utc(a.current_period_end),
    endsOn: utc(a.cancels_at),
    paymentFailed: needsCard(a),
    canChange: !!provider?.ready(),
    canManage: !!provider?.ready() && !!provider.managePage,
    store: provider?.store ?? null,
    endsWithAccount: provider?.endsWithAccount ?? false,
  };
}

/** The subscription as the processor sees it now, or our last copy when it can't say. */
export async function loadSubscription(account: Account): Promise<SubscriptionView> {
  const provider = billingProvider(account);
  if (!provider?.ready() || overLimit(`subscription-read|${account.user_id}`, 20)) return viewOf(account, provider);
  const live = await provider.read(account);
  if (live === "unreachable") return viewOf(account, provider);
  const saved = await saveBilling(account, live);
  return viewOf(saved === "unreachable" ? account : saved, provider, live);
}

export interface Changed {
  subscription: SubscriptionView;
  /** A confirmation email really went out. */
  emailed: boolean;
}

/** Cancels or resubscribes, and returns how things stand. "store" means only the app store can. Throws when the processor didn't do it. */
export async function changeSubscription(account: Account, action: "cancel" | "resume", timeZone?: string): Promise<Changed | "store"> {
  const provider = billingProvider(account);
  if (provider?.store) return "store";
  const before = viewOf(account, provider);
  if (!provider) return { subscription: before, emailed: false };
  if (!provider.ready()) throw new Error("No payment processor is connected");
  const after = await provider[action](account);
  // The processor has done it. If our copy can't be saved now, the next look repairs it.
  const saved = await saveBilling(account, after);
  const subscription = viewOf(saved === "unreachable" ? { ...account, ...billingFields(after) } : saved, provider, after);
  // One email per cancel: a repeated tap finds it canceled already.
  const news = action === "cancel" && before.kind === "paid" && !before.endsOn;
  const endsOn = subscription.kind === "paid" ? subscription.endsOn : null;
  return { subscription, emailed: news && (await sendCancellationEmail(cancellationEmail(account.email, before, endsOn, timeZone))) };
}
