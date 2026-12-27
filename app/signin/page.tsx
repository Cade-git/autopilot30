import { redirect } from "next/navigation";
import { ContinueToCheckout } from "@/components/account/ContinueToCheckout";
import { SignInForm } from "@/components/account/SignInForm";
import { isPaywallEnabled } from "@/lib/flags";
import { signedInDestination } from "@/lib/onboardingGate";
import { checkAccess } from "@/lib/server/access";
import { readNext } from "@/lib/server/account";
import { business } from "@/lib/server/business";
import { accountHasCompletedPlan } from "@/lib/server/profile";
import { googleOn } from "@/lib/server/supabase";

export const metadata = { title: "Your account", robots: { index: false } };

/** Sign up or sign in. With ?next=yearly or ?next=monthly it carries on to the payment page. */
export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = readNext(params.next);
  const access = await checkAccess();
  const account = access !== "unreachable" && access.account;
  if (account) {
    if (!isPaywallEnabled() || access.paid) {
      redirect(signedInDestination(await accountHasCompletedPlan(access.token)));
    }
    if (!next) redirect("/#price");
  }
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
      {account && next ? (
        <ContinueToCheckout interval={next} />
      ) : (
        <SignInForm
          next={next}
          google={await googleOn()}
          googleFailed={params.problem === "google"}
          legal={business() !== null}
          start={params.mode === "signup" || next ? "signup" : "signin"}
        />
      )}
    </main>
  );
}
