"use client";

import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ReviewPrompt } from "@/components/review/ReviewPrompt";
import { demoSessionActive } from "@/lib/demoSession";
import { filmingSessionActive } from "@/lib/filming";
import { reviewContextFromApp, shouldShowReviewPrompt } from "@/lib/review/prompt";
import { guidedWorkoutActive, subscribeGuidedWorkout } from "@/lib/review/workoutGate";
import { useApp } from "@/lib/store";

/** Decides when the review card opens and records show / dismiss / submit on the account. */
export function ReviewPromptHost() {
  const app = useApp();
  const pathname = usePathname() ?? "";
  const [workoutActive, setWorkoutActive] = useState(false);
  const [open, setOpen] = useState(false);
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

  const eligible = !!app.checked && !!context && shouldShowReviewPrompt(context, new Date());

  useEffect(() => {
    if (thanksHold) return;
    if (!eligible) {
      setOpen(false);
      return;
    }
    setOpen(true);
    markShown();
  }, [eligible, markShown, thanksHold]);

  if (!context) return null;

  return (
    <ReviewPrompt
      open={open}
      appDay={context.appDay}
      onDismiss={() => {
        setThanksHold(false);
        setOpen(false);
        if (!submitted.current && !app.state?.reviewSubmittedAt) dismiss();
      }}
      onSubmit={async (input) => {
        setThanksHold(true);
        try {
          await submit({ ...input, appDay: context.appDay });
          submitted.current = true;
        } catch (error) {
          setThanksHold(false);
          throw error;
        }
      }}
    />
  );
}
