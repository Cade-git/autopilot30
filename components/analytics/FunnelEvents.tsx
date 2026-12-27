"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { isDemo } from "@/lib/demo";
import { loggedAnything, track } from "@/lib/funnel";
import { hasCompletedQuiz } from "@/lib/onboardingGate";
import { useApp } from "@/lib/store";

/** Draws nothing. Reports the steps of the beta funnel that can be told from the app's state (see lib/funnel.ts). */
export function FunnelEvents() {
  const { state, today, checked, accountUser } = useApp();
  const pathname = usePathname();
  const real = !!state && !isDemo(state) && hasCompletedQuiz(state);
  const planOpen = real && pathname === "/onboarding/plan";
  const user = real && checked && state.access === "paid" ? accountUser : null;
  const logged = !!user && !!state && loggedAnything(state, today);

  useEffect(() => { if (planOpen) track("plan_viewed"); }, [planOpen]);
  useEffect(() => { if (user) track("opened", user, today); }, [user, today]);
  useEffect(() => { if (user && logged) track("logged", user, today); }, [user, today, logged]);
  return null;
}
