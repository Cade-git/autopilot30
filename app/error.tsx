"use client";

import { RecoveryScreen } from "@/components/layout/RecoveryScreen";

/** Shown instead of a blank page if a screen crashes. Saved data is untouched. */
export default function ErrorScreen({ retry, reset }: { retry?: () => void; reset?: () => void }) {
  return (
    <RecoveryScreen
      title="This page didn't load"
      body="Your plan, weigh-ins, and meals are still saved. Try again, or go back to Today."
      primaryLabel="Try again"
      onPrimary={() => (retry ?? reset)?.()}
    />
  );
}
