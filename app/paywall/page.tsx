import { redirect } from "next/navigation";
import { SignedInContinue } from "@/components/account/SignedInContinue";
import { PublicPaywall } from "@/components/site/PublicPaywall";
import { SIGN_UP_PATH } from "@/lib/clickwrap";
import { isPaywallEnabled } from "@/lib/flags";
import { signedInDestination } from "@/lib/onboardingGate";
import { checkAccess } from "@/lib/server/access";
import { accountHasCompletedPlan } from "@/lib/server/profile";

export const metadata = { title: "Start your plan", robots: { index: false } };

/** Public paywall after the Day-1 preview. Clickwrap stays required; demo skip never appears here. */
export default async function PaywallPage() {
  if (!isPaywallEnabled()) {
    const access = await checkAccess();
    if (access !== "unreachable" && access.account) {
      if (await accountHasCompletedPlan(access.token)) redirect(signedInDestination(true));
      return <SignedInContinue />;
    }
    redirect(SIGN_UP_PATH);
  }
  return <PublicPaywall />;
}
