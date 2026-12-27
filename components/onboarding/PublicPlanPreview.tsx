"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Skeleton } from "@/components/layout/AppScreen";
import { PlanReveal } from "@/components/onboarding/PlanReveal";
import { hasCompletedQuiz } from "@/lib/onboardingGate";
import { useApp } from "@/lib/store";

/** Shows the visitor's generated Day-1 meals, then continues to checkout or free sign-up. */
export function PublicPlanPreview() {
  const { state, today, checked, accountEmail } = useApp();
  const router = useRouter();
  const ready = hasCompletedQuiz(state);

  useEffect(() => {
    if (!checked) return;
    if (!ready) router.replace("/onboarding");
  }, [checked, ready, router]);

  if (!state?.profile || !state.targets || !today || !ready) return <Skeleton />;
  const signedIn = !!accountEmail || state.access === "paid";
  return <PlanReveal profile={state.profile} targets={state.targets} plan={state.plan} today={today} preview signedIn={signedIn} />;
}
