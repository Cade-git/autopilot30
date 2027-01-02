"use client";

import { useEffect, useRef, useState } from "react";
import { ReviewPrompt } from "@/components/review/ReviewPrompt";
import { useApp } from "@/lib/store";
import { claimPrompt } from "@/lib/ui/promptCoordinator";
import { useInstallDue, useReviewDue } from "@/lib/ui/usePromptsDue";

/** Decides when the review card opens and records show / dismiss / submit on the account. */
export function ReviewPromptHost() {
  const app = useApp();
  const { gated, due } = useReviewDue();
  const installDue = useInstallDue();
  const [open, setOpen] = useState(false);
  const [thanksHold, setThanksHold] = useState(false);
  const submitted = useRef(false);
  const { today } = app;
  const markShown = app.markReviewPromptShown;
  const dismiss = app.dismissReviewPrompt;
  const submit = app.submitAppReview;

  useEffect(() => {
    if (thanksHold) return;
    // Whether the Home Screen card goes first is known a moment later than the page.
    if (!due || installDue === null || !claimPrompt("review", today, { review: true, install: installDue })) {
      setOpen(false);
      return;
    }
    setOpen(true);
    markShown();
  }, [due, installDue, markShown, thanksHold, today]);

  if (!gated) return null;

  return (
    <ReviewPrompt
      open={open}
      appDay={gated.appDay}
      onDismiss={() => {
        setThanksHold(false);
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
