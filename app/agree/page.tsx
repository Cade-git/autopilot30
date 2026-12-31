import { redirect } from "next/navigation";
import { AgreeForm } from "@/components/account/AgreeForm";
import { AUTH_CARD, AUTH_MAIN } from "@/components/account/authFrame";
import { checkAccess } from "@/lib/server/access";
import { readReturnPath } from "@/lib/server/account";
import { hasConsent } from "@/lib/server/consent";
import { signedInDestination } from "@/lib/onboardingGate";
import { accountHasCompletedPlan } from "@/lib/server/profile";

export const metadata = { title: "Agree to continue", robots: { index: false, follow: false } };

/** Signed-in people with no consent row confirm the agreement here. Signed-out visitors go to sign-in. */
export default async function AgreePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = readReturnPath(params.next);
  const access = await checkAccess();
  if (access === "unreachable" || !access.account) redirect(next ? `/signin?next=${encodeURIComponent(next)}` : "/signin");
  if (await hasConsent(access.account.user_id)) {
    if (next) redirect(next);
    redirect(signedInDestination(await accountHasCompletedPlan(access.token)));
  }
  return (
    <main className={AUTH_MAIN}>
      <div className={AUTH_CARD}>
        <AgreeForm next={next} />
      </div>
    </main>
  );
}
