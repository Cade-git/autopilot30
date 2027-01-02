"use client";

import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { useInstall } from "@/components/pwa/InstallProvider";
import { cycleStartDateOf } from "@/lib/cycle";
import { isDemo, isFilming } from "@/lib/demo";
import { demoSessionActive } from "@/lib/demoSession";
import { filmingSessionActive } from "@/lib/filming";
import { currentDayNumber } from "@/lib/plan";
import { finishSetupShownThisOpen, shouldShowFinishSetup } from "@/lib/profile/finishSetup";
import { dayChecklist } from "@/lib/progress";
import { installCardFits } from "@/lib/pwa";
import { reviewContextFromApp, shouldShowReviewPrompt } from "@/lib/review/prompt";
import { useApp } from "@/lib/store";
import { useGuidedWorkoutActive } from "@/lib/ui/useGuidedWorkoutActive";

/** Whether the review question is due. The rules are lib/review's own; this only gathers what they ask for. */
export function useReviewDue() {
  const app = useApp();
  const pathname = usePathname() ?? "";
  const workoutActive = useGuidedWorkoutActive();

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

/**
 * Whether the Home Screen card is due: after the first day, until it is installed or answered. Null until the device has
 * said, and on Android until the browser had a moment to bring its install question: whoever asks first takes the day.
 * Only for somebody signed in: an iPhone's Home Screen app starts with its own empty storage.
 */
export function useInstallDue(): boolean | null {
  const { state, today, accountUser, consented } = useApp();
  const { installed, place, native, nativeComing, cardOver } = useInstall();
  const firstDayDone = useMemo(() => {
    if (!state?.profile || !state.plan.length || isDemo(state) || isFilming(state)) return false;
    return currentDayNumber(cycleStartDateOf(state) || state.profile.startDate, today) > 1 ||
      state.plan.some((day) => day.date <= today && dayChecklist(day, state.logs[day.date]).complete);
  }, [state, today]);
  if (installed === null || place === null || cardOver === null) return null;
  if (installed || cardOver || state?.settings.installBannerDismissed || demoSessionActive()) return false;
  if (!firstDayDone || !accountUser || consented !== true) return false;
  if (installCardFits(place, native)) return true;
  return nativeComing && installCardFits(place, true) ? null : false;
}
