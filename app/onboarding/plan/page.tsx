import { PublicPlanPreview } from "@/components/onboarding/PublicPlanPreview";
import { checkAccess } from "@/lib/server/access";

export const metadata = { title: "Your Day-1 plan", robots: { index: false } };

/** Personalized Day-1 preview after the public quiz, before sign-up or the paywall. */
export default async function OnboardingPlanPage() {
  const access = await checkAccess();
  const signedIn = access !== "unreachable" && !!access.account;
  return <PublicPlanPreview signedIn={signedIn} />;
}
