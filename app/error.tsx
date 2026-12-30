"use client";

import { useEffect } from "react";
import { RecoveryScreen } from "@/components/layout/RecoveryScreen";
import { reportError } from "@/lib/insights/report";

/** Shown instead of a blank page if a screen crashes. Saved data is untouched. */
export default function ErrorScreen({ error, retry, reset }: { error?: unknown; retry?: () => void; reset?: () => void }) {
  useEffect(() => reportError(error), [error]);
  return (
    <RecoveryScreen
      title="This page didn't load"
      body="Your plan, weigh-ins, and meals are still saved. Try again, or go back to Today."
      primaryLabel="Try again"
      onPrimary={() => (retry ?? reset)?.()}
    />
  );
}
