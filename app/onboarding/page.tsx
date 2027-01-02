import { Suspense } from "react";
import { Onboarding } from "@/components/onboarding/Onboarding";
import { QuizSkeleton } from "@/components/onboarding/QuizStep";

export const metadata = { title: "Build your plan", robots: { index: false } };

/** Public quiz. Cold visitors answer first, then see a Day-1 preview and sign-up or the paywall. */
export default function OnboardingPage() {
  return (
    <Suspense fallback={<QuizSkeleton />}>
      <Onboarding />
    </Suspense>
  );
}
