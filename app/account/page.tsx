import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountActions } from "@/components/account/AccountActions";
import { SubscriptionCard } from "@/components/account/SubscriptionCard";
import { isPaywallEnabled } from "@/lib/flags";
import { checkAccess } from "@/lib/server/access";

export const metadata = { title: "Your account", robots: { index: false } };

/** Works without a paid subscription too, so anyone can fix a card, cancel, sign out or delete the account. */
export default async function AccountPage() {
  const access = await checkAccess();
  if (access !== "unreachable" && !access.account) redirect("/signin");
  const account = access !== "unreachable" ? access.account : null;
  const paywall = isPaywallEnabled();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-4 py-10">
      <h1 className="screen-title">Your account</h1>
      {access === "unreachable" || !account ? (
        <p role="alert" className="mt-2 text-muted">We couldn&apos;t load your account just now. Try again in a minute.</p>
      ) : (
        <>
          <div className="surface-card mt-4 flex items-center gap-3 rounded-[22px] p-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-pale text-lg font-semibold text-link" aria-hidden>
              {(account.email[0] ?? "E").toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold">{account.email}</p>
              <p className="text-sm text-muted">
                {paywall ? "Your plan is saved to this account." : "Free access. Your plan is saved to this account."}
              </p>
            </div>
          </div>
          <h2 className="mb-2 mt-6 px-1 font-sans text-[13px] font-semibold tracking-normal text-muted">Subscription</h2>
          <div className="surface-card divide-y divide-line overflow-hidden rounded-[22px]"><SubscriptionCard /></div>
          <div className="surface-card mt-4 overflow-hidden rounded-[22px]">
            <div className="space-y-2 p-3">
              <AccountActions />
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
