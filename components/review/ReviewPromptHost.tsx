"use client";

import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ReviewPrompt } from "@/components/review/ReviewPrompt";
import { demoSessionActive } from "@/lib/demoSession";
import { filmingSessionActive } from "@/lib/filming";
import { finishSetupShownThisOpen, shouldShowFinishSetup } from "@/lib/profile/finishSetup";
import { reviewContextFromApp, shouldShowReviewPrompt } from "@/lib/review/prompt";
import { REVIEW_OPEN_EVENT } from "@/lib/settingsUi";
import { guidedWorkoutActive, subscribeGuidedWorkout } from "@/lib/review/workoutGate";
import { useApp } from "@/lib/store";

/** Decides when the review card opens and records show / dismiss / submit on the account. */
export function ReviewPromptHost() {
  const app = useApp();
  const pathname = usePathname() ?? "";
  const [workoutActive, setWorkoutActive] = useState(false);
  const [open, setOpen] = useState(false);
  const [forced, setForced] = useState(false);
  const [thanksHold, setThanksHold] = useState(false);
  const submitted = useRef(false);
  const markShown = app.markReviewPromptShown;
  const dismiss = app.dismissReviewPrompt;
  const submit = app.submitAppReview;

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

  const eligible = !!app.checked && !!gated && shouldShowReviewPrompt(gated, new Date());

  useEffect(() => {
    if (thanksHold) return;
    if (!eligible && !forced) {
      setOpen(false);
      return;
    }
    if (eligible) {
      setOpen(true);
      markShown();
    }
  }, [eligible, forced, markShown, thanksHold]);

  useEffect(() => {
    const openFromSettings = () => {
      setForced(true);
      setOpen(true);
      markShown();
    };
    window.addEventListener(REVIEW_OPEN_EVENT, openFromSettings);
    return () => window.removeEventListener(REVIEW_OPEN_EVENT, openFromSettings);
  }, [markShown]);

  if (!gated) return null;

  return (
    <ReviewPrompt
      open={open}
      appDay={gated.appDay}
      onDismiss={() => {
        setThanksHold(false);
        setForced(false);
        setOpen(false);
        if (!submitted.current && !app.state?.reviewSubmittedAt) dismiss();
      }}
      onSubmit={async (input) => {
        setThanksHold(true);
        try {
          await submit({ ...input, appDay: gated.appDay });
          submitted.current = true;
        } catch (error) {
          setThanksHold(false);
          throw error;
        }
      }}
    />
  );
}
