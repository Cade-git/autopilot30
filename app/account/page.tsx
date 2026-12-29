import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountActions } from "@/components/account/AccountActions";
import { ManageSubscription } from "@/components/account/ManageSubscription";
import { REFUND_PROMISE } from "@/lib/clickwrap";
import { isPaywallEnabled } from "@/lib/flags";
import { checkAccess, isPaid, needsCard, TEST_STATUS } from "@/lib/server/access";
import type { Account } from "@/lib/server/account";

export const metadata = { title: "Your account", robots: { index: false } };

const day = (iso: string | null) =>
  iso && new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

function subscriptionText(a: Account, paid: boolean): string {
  const name = a.plan_interval === "yearly" ? "Yearly subscription" : a.plan_interval === "monthly" ? "Monthly subscription" : "Subscription";
  if (a.status === TEST_STATUS) return `${name} (test)`;
  if (needsCard(a)) return `${name}: the last payment failed. Update your card to keep your plan.`;
  if (!paid) return "No active subscription.";
  return a.cancels_at ? `${name}, cancelled. It stays open until ${day(a.cancels_at)}.` : `${name}. Renews ${day(a.current_period_end) ?? "automatically"}.`;
}

const row = "flex min-h-[52px] items-center justify-between gap-3 px-4 py-3";

/** Works without a paid subscription too, so anyone can fix a card, cancel, sign out or delete the account. */
export default async function AccountPage() {
  const access = await checkAccess();
  if (access !== "unreachable" && !access.account) redirect("/signin");
  const account = access !== "unreachable" ? access.account : null;
  const paywall = isPaywallEnabled();
  const subscribed = !!account && isPaid(account);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-4 py-10">
      <Link href="/settings" aria-label="Back to Settings" className="btn-sheen mb-4 grid size-11 place-items-center rounded-full border border-line">
        <ChevronLeft size={22} strokeWidth={1.75} aria-hidden />
      </Link>
      <h1 className="screen-title">Your account</h1>
      {access === "unreachable" || !account ? (
        <p role="alert" className="mt-2 text-muted">We couldn&apos;t load your account just now. Try again in a minute.</p>
      ) : (
        <>
          <div className="surface-card mt-4 flex items-center gap-3 rounded-card p-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-pale text-lg font-semibold text-link" aria-hidden>
              {(account.email[0] ?? "E").toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold">{account.email}</p>
              <p className="text-sm text-muted">
                {paywall ? subscriptionText(account, subscribed) : "Free access. Your plan is saved to this account."}
              </p>
            </div>
          </div>
          {paywall && <p className="mt-4 px-1 text-sm text-muted">{REFUND_PROMISE}</p>}
          <div className="surface-card mt-4 divide-y divide-line overflow-hidden rounded-card">
            {paywall && account.stripe_subscription_id && (subscribed || needsCard(account)) && (
              <ManageSubscription className={`${row} w-full font-semibold text-action`} />
            )}
            <div className="space-y-2 p-3">
              <AccountActions subscribed={paywall && !!account.stripe_subscription_id && (subscribed || needsCard(account))} />
            </div>
          </div>
          <Link href={!paywall || access.paid ? "/today" : "/#price"} className="mt-6 flex min-h-11 items-center justify-center font-semibold text-action">
            {!paywall || access.paid ? "Back to my plan" : "See the plans"}
          </Link>
        </>
      )}
    </main>
  );
}
