"use client";

import { useEffect } from "react";
import { RecoveryScreen } from "@/components/layout/RecoveryScreen";
import { reloadIfOutdated } from "@/lib/update";

/** Shown instead of a blank page if a screen crashes. Saved data is untouched. */
export default function ErrorScreen({ retry, reset }: { retry?: () => void; reset?: () => void }) {
  // A copy of an older release may name files that are gone.
  useEffect(() => void reloadIfOutdated(), []);
  return (
    <RecoveryScreen
      title="This page didn't load"
      body="Your plan, weigh-ins, and meals are still saved. Try again, or go back to Today."
      primaryLabel="Try again"
      onPrimary={() => (retry ?? reset)?.()}
    />
  );
}
