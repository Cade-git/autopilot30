import { redirect } from "next/navigation";
import { ContinueToCheckout } from "@/components/account/ContinueToCheckout";
import { SignInForm } from "@/components/account/SignInForm";
import { SignedInContinue } from "@/components/account/SignedInContinue";
import { isPaywallEnabled } from "@/lib/flags";
import { signedInDestination } from "@/lib/onboardingGate";
import { checkAccess } from "@/lib/server/access";
import { readNext, readReturnPath } from "@/lib/server/account";
import { business } from "@/lib/server/business";
import { accountHasCompletedPlan } from "@/lib/server/profile";
import { googleOn } from "@/lib/server/supabase";

export const metadata = { title: "Your account", robots: { index: false } };

/** Sign up or sign in. With ?next=yearly or ?next=monthly it carries on to the payment page. */
export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = readNext(params.next);
  const returnTo = readReturnPath(params.next);
  const access = await checkAccess();
  const account = access !== "unreachable" && access.account;
  if (account) {
    if (!isPaywallEnabled() || access.paid) {
      // The quiz lives in localStorage until the browser syncs it, so a missing
      // Supabase plan cannot be decided here. SignedInContinue reads the device.
      if (await accountHasCompletedPlan(access.token)) redirect(returnTo ?? signedInDestination(true));
      return (
        <main className="flex min-h-dvh flex-col justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]">
          <div className="mx-auto w-full max-w-[400px]">
            <SignedInContinue returnTo={returnTo} />
          </div>
        </main>
      );
    }
    if (!next) redirect("/#price");
  }
  return (
    <main className="flex min-h-dvh flex-col justify-center overflow-x-clip bg-[radial-gradient(60%_40%_at_50%_0%,rgb(var(--pale)/0.7),transparent_70%)] px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]">
      <div className="mx-auto w-full max-w-[400px] md:rounded-card md:border md:border-line md:bg-surface md:p-8 md:shadow-card">
        {account && next ? (
          <ContinueToCheckout interval={next} />
        ) : (
          <SignInForm
            next={next}
            returnTo={returnTo}
            google={await googleOn()}
            googleFailed={params.problem === "google"}
            problem={typeof params.problem === "string" && params.problem.trim() ? params.problem : null}
            legal={business() !== null}
            start={params.mode === "signup" || next ? "signup" : "signin"}
          />
        )}
      </div>
    </main>
  );
}
