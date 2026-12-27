"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Skeleton } from "@/components/layout/AppScreen";
import { PlanReveal } from "@/components/onboarding/PlanReveal";
import { hasCompletedQuiz } from "@/lib/onboardingGate";
import { targetsOn } from "@/lib/checkin";
import { useApp } from "@/lib/store";

/** Shows the visitor's generated Day-1 meals, then continues to checkout or free sign-up. */
export function PublicPlanPreview({ signedIn: serverSignedIn = false }: { signedIn?: boolean }) {
  const { state, today, checked, accountEmail, accountUser } = useApp();
  const router = useRouter();
  const ready = hasCompletedQuiz(state);
  const signedIn = serverSignedIn || !!accountUser || !!accountEmail || state?.access === "paid";

  useEffect(() => {
    if (!checked) return;
    if (!ready) router.replace("/onboarding");
  }, [checked, ready, router]);

  if (!state?.profile || !state.targets || !today || !ready) return <Skeleton />;
  if (!checked && !serverSignedIn) return <Skeleton />;
  return <PlanReveal profile={state.profile} targets={targetsOn({ ...state, targets: state.targets }, today)} plan={state.plan} today={today} preview signedIn={signedIn} />;
}
