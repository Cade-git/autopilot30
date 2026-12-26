"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Skeleton } from "@/components/layout/AppScreen";
import { PlanReveal } from "@/components/onboarding/PlanReveal";
import { useApp } from "@/lib/store";

/** Shows the visitor's generated Day-1 meals, then continues to checkout or free sign-up. */
export function PublicPlanPreview() {
  const { state, today, checked } = useApp();
  const router = useRouter();
  const ready = !!state?.profile && !!state.targets && state.plan.length > 0;

  useEffect(() => {
    if (!checked) return;
    if (!ready) router.replace("/onboarding");
    else if (state?.access === "paid") router.replace("/today");
  }, [checked, ready, router, state?.access]);

  if (!state?.profile || !state.targets || !today || !ready) return <Skeleton />;
  return <PlanReveal profile={state.profile} targets={state.targets} plan={state.plan} today={today} preview />;
}
