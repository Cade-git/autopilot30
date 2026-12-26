import { PublicPlanPreview } from "@/components/onboarding/PublicPlanPreview";

export const metadata = { title: "Your Day-1 plan", robots: { index: false } };

/** Personalized Day-1 preview after the public quiz, before sign-up or the paywall. */
export default function OnboardingPlanPage() {
  return <PublicPlanPreview />;
}
