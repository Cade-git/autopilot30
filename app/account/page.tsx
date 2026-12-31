import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountActions } from "@/components/account/AccountActions";
import { backLink } from "@/components/settings/accountBack";
import { emailParts } from "@/components/settings/settingsView";
import { SubscriptionCard } from "@/components/account/SubscriptionCard";
import { isPaywallEnabled } from "@/lib/flags";
import { checkAccess } from "@/lib/server/access";

export const metadata = { title: "Your account", robots: { index: false } };

/** The same touch answer as the rows in Settings, for rows the account components draw themselves. */
const pressInside = "[&>button]:transition-colors [&>button]:duration-press [&>button:active]:bg-inset lg:[&>button:hover]:bg-inset";
/** The support address stays with its full stop when the line wraps, and keeps a tall touch area. */
const subscriptionFit = "[&_p>a]:inline [&_p>a]:py-3.5 [&>a:active]:bg-inset [&>button:active]:bg-inset [&>div>button:active]:bg-inset";

/** Works without a paid subscription too, so anyone can fix a card, cancel, sign out or delete the account. */
export default async function AccountPage({ searchParams }: { searchParams?: Promise<{ from?: string | string[] }> }) {
  const [access, query] = await Promise.all([checkAccess(), searchParams]);
  if (access !== "unreachable" && !access.account) redirect("/signin");
  const account = access !== "unreachable" ? access.account : null;
  const paywall = isPaywallEnabled();
  const toPlan = access === "unreachable" || !paywall || access.paid;
  const back = backLink(toPlan, query?.from === "settings");
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-4 pb-10 pt-[calc(8px+env(safe-area-inset-top))] lg:max-w-xl lg:pt-6">
      <Link href={back.href} className="-ml-2 flex min-h-11 items-center gap-0.5 self-start rounded-full pl-1 pr-3 font-semibold text-action transition-colors duration-press active:bg-inset">
        <ChevronLeft size={22} strokeWidth={1.75} aria-hidden />
        {back.label}
      </Link>
      <h1 className="screen-title mt-3">Your account</h1>
      {access === "unreachable" || !account ? (
        <p role="alert" className="mt-2 text-muted">We couldn&apos;t load your account just now. Try again in a minute.</p>
      ) : (
        <>
          <div className="surface-card mt-4 flex items-center gap-3 rounded-card p-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-pale text-lg font-semibold text-link" aria-hidden>
              {(account.email[0] ?? "E").toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="font-semibold leading-snug [overflow-wrap:anywhere]">{emailParts(account.email)[0]}<wbr />{emailParts(account.email)[1]}</p>
              <p className="text-sm text-muted">
                {paywall ? "Your plan is saved to this account." : "Free access. Your plan is saved to this account."}
              </p>
            </div>
          </div>
          <h2 className="mb-2 mt-6 px-1 font-sans text-caption font-semibold tracking-normal text-muted">Subscription</h2>
          <div className={`surface-card divide-y divide-line overflow-hidden rounded-card ${subscriptionFit}`}><SubscriptionCard /></div>
          <div className="surface-card mt-4 divide-y divide-line overflow-hidden rounded-card">
            <div className={pressInside}><AccountActions showDelete={false} /></div>
            <div className={pressInside}><AccountActions showSignOut={false} /></div>
          </div>
        </>
      )}
    </main>
  );
}
