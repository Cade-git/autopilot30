import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountActions } from "@/components/account/AccountActions";
import { ManageSubscription } from "@/components/account/ManageSubscription";
import { REFUND_PROMISE } from "@/lib/clickwrap";
import { checkAccess, needsCard, TEST_STATUS } from "@/lib/server/access";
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

/** Works without a paid subscription too, so anyone can fix a card, cancel, sign out or delete the account. */
export default async function AccountPage() {
  const access = await checkAccess();
  if (access !== "unreachable" && !access.account) redirect("/signin");
  const account = access !== "unreachable" ? access.account : null;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
      <h1 className="text-[32px] font-extrabold leading-tight">Your account</h1>
      {access === "unreachable" || !account ? (
        <p role="alert" className="mt-2 text-muted">We couldn&apos;t load your account just now. Try again in a minute.</p>
      ) : (
        <>
          <p className="mt-2 break-words text-muted">Signed in as {account.email}</p>
          <p className="mb-2 mt-4">{subscriptionText(account, access.paid)}</p>
          <p className="mb-4 text-sm text-muted">{REFUND_PROMISE}</p>
          <div className="space-y-2">
            {account.stripe_subscription_id && (access.paid || needsCard(account)) && (
              <ManageSubscription className="flex min-h-11 w-full items-center justify-center font-semibold text-action" />
            )}
            <AccountActions subscribed={!!account.stripe_subscription_id && (access.paid || needsCard(account))} />
          </div>
          <Link href={access.paid ? "/today" : "/#price"} className="mt-6 flex min-h-11 items-center justify-center font-semibold text-action">
            {access.paid ? "Back to my plan" : "See the plans"}
          </Link>
        </>
      )}
    </main>
  );
}
