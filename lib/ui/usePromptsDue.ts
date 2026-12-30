"use client";

import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { demoSessionActive } from "@/lib/demoSession";
import { filmingSessionActive } from "@/lib/filming";
import { finishSetupShownThisOpen, shouldShowFinishSetup } from "@/lib/profile/finishSetup";
import { reviewContextFromApp, shouldShowReviewPrompt } from "@/lib/review/prompt";
import { guidedWorkoutActive, subscribeGuidedWorkout } from "@/lib/review/workoutGate";
import { useApp } from "@/lib/store";

export function useWorkoutActive(): boolean {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const sync = () => setActive(guidedWorkoutActive());
    sync();
    return subscribeGuidedWorkout(sync);
  }, []);
  return active;
}

export function useFinishSetupOpen(): boolean {
  const app = useApp();
  const pathname = usePathname() ?? "";
  return (typeof window !== "undefined" && finishSetupShownThisOpen()) ||
    shouldShowFinishSetup(app.state, {
      signedIn: !!app.accountUser,
      demo: typeof window !== "undefined" && demoSessionActive(),
      filming: typeof window !== "undefined" && filmingSessionActive(),
      pathname,
      onboarding: pathname === "/onboarding" || pathname.startsWith("/onboarding/"),
    });
}

/** Whether the review question is due. The rules are lib/review's own; this only gathers what they ask for. */
export function useReviewDue() {
  const app = useApp();
  const pathname = usePathname() ?? "";
  const workoutActive = useWorkoutActive();
  const finishSetup = useFinishSetupOpen();
  const context = useMemo(
    () =>
      reviewContextFromApp({
        state: app.state,
        today: app.today,
        signedIn: !!app.accountUser,
        pathname,
        demoSession: typeof window !== "undefined" && demoSessionActive(),
        filmingSession: typeof window !== "undefined" && filmingSessionActive(),
        workoutActive,
      }),
    [app.accountUser, app.state, app.today, pathname, workoutActive],
  );
  const gated = context ? { ...context, finishSetup } : null;
  return { gated, due: !!app.checked && !!gated && shouldShowReviewPrompt(gated, new Date()) };
}
