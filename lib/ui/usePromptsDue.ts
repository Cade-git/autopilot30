"use client";

import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useInstall } from "@/components/pwa/InstallProvider";
import { cycleStartDateOf } from "@/lib/cycle";
import { isDemo, isFilming } from "@/lib/demo";
import { demoSessionActive } from "@/lib/demoSession";
import { filmingSessionActive } from "@/lib/filming";
import { currentDayNumber } from "@/lib/plan";
import { finishSetupShownThisOpen, shouldShowFinishSetup } from "@/lib/profile/finishSetup";
import { dayChecklist } from "@/lib/progress";
import { readInstallDismissed } from "@/lib/pwa";
import { reviewContextFromApp, shouldShowReviewPrompt } from "@/lib/review/prompt";
import { guidedWorkoutActive, subscribeGuidedWorkout } from "@/lib/review/workoutGate";
import { useApp } from "@/lib/store";

/** Whether the review question is due. The rules are lib/review's own; this only gathers what they ask for. */
export function useReviewDue() {
  const app = useApp();
  const pathname = usePathname() ?? "";
  const [workoutActive, setWorkoutActive] = useState(false);
  useEffect(() => {
    const sync = () => setWorkoutActive(guidedWorkoutActive());
    sync();
    return subscribeGuidedWorkout(sync);
  }, []);

  const finishSetup =
    (typeof window !== "undefined" && finishSetupShownThisOpen()) ||
    shouldShowFinishSetup(app.state, {
      signedIn: !!app.accountUser,
      demo: typeof window !== "undefined" && demoSessionActive(),
      filming: typeof window !== "undefined" && filmingSessionActive(),
      pathname,
      onboarding: pathname === "/onboarding" || pathname.startsWith("/onboarding/"),
    });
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

/** Whether the Home Screen card is due: after the first day, until it is installed or answered. Null until the device has said. */
export function useInstallDue(): boolean | null {
  const { state, today } = useApp();
  const { installed } = useInstall();
  const [dismissed, setDismissed] = useState<boolean | null>(null);
  const answered = !!state?.settings.installBannerDismissed;
  useEffect(() => setDismissed(answered || demoSessionActive() || readInstallDismissed(window.localStorage)), [answered]);
  const firstDayDone = useMemo(() => {
    if (!state?.profile || !state.plan.length || isDemo(state) || isFilming(state)) return false;
    return currentDayNumber(cycleStartDateOf(state) || state.profile.startDate, today) > 1 ||
      state.plan.some((day) => day.date <= today && dayChecklist(day, state.logs[day.date]).complete);
  }, [state, today]);
  if (dismissed === null || installed === null) return null;
  return firstDayDone && !installed && !dismissed;
}
