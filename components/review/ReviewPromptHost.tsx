"use client";

import { useEffect, useRef, useState } from "react";
import { useInstall } from "@/components/pwa/InstallProvider";
import { ReviewPrompt } from "@/components/review/ReviewPrompt";
import { useApp } from "@/lib/store";
import { claimPrompt } from "@/lib/ui/promptCoordinator";
import { useReviewDue } from "@/lib/ui/usePromptsDue";

/** Decides when the review card opens and records show / dismiss / submit on the account. */
export function ReviewPromptHost() {
  const app = useApp();
  const { gated, due } = useReviewDue();
  const { installDue, welcomeDue } = useInstall();
  const [open, setOpen] = useState(false);
  const [thanksHold, setThanksHold] = useState(false);
  const submitted = useRef(false);
  const { today } = app;
  const markShown = app.markReviewPromptShown;
  const dismiss = app.dismissReviewPrompt;
  const submit = app.submitAppReview;

  useEffect(() => {
    if (thanksHold) return;
    // Whether the Home Screen card or the welcome goes first is known a moment later than the page.
    if (!due || installDue === null || welcomeDue === null || !claimPrompt("review", today, { review: true, install: installDue, welcome: welcomeDue })) {
      setOpen(false);
      return;
    }
    setOpen(true);
    markShown();
  }, [due, installDue, markShown, thanksHold, today, welcomeDue]);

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
