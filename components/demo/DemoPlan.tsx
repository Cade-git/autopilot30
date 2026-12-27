"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Skeleton } from "@/components/layout/AppScreen";
import { PlanReveal } from "@/components/onboarding/PlanReveal";
import { targetsOn } from "@/lib/checkin";
import { useApp } from "@/lib/store";

/** Shows the quiz-generated plan, then continues to the demo paywall. */
export function DemoPlan() {
  const { state, today, checked } = useApp();
  const router = useRouter();
  const ready = !!state?.profile && !!state.targets && state.plan.length > 0;

  useEffect(() => {
    if (!checked) return;
    if (!ready) router.replace("/demo");
  }, [checked, ready, router]);

  if (!state?.profile || !state.targets || !today || !ready) return <Skeleton />;
  return <PlanReveal profile={state.profile} targets={targetsOn({ ...state, targets: state.targets }, today)} plan={state.plan} today={today} demo preview />;
}
