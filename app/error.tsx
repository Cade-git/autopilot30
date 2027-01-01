"use client";

import { useEffect } from "react";
import { RecoveryScreen } from "@/components/layout/RecoveryScreen";
import { APP_NAME } from "@/lib/config";
import { reportError } from "@/lib/insights/count";
import { reloadIfOutdated } from "@/lib/update";

/** Shown instead of a blank page if a screen crashes. Saved data is untouched. */
export default function ErrorScreen({ error, retry, reset }: { error?: unknown; retry?: () => void; reset?: () => void }) {
  useEffect(() => void reportError(error), [error]);
  // A copy of an older release may name files that are gone.
  useEffect(() => void reloadIfOutdated(), []);
  // The browser tab says what happened, and gets its own name back when the page does load.
  useEffect(() => {
    const before = document.title;
    document.title = `This page didn't load: ${APP_NAME}`;
    return () => { document.title = before; };
  }, []);
  return (
    <RecoveryScreen
      title="This page didn't load"
      body="Your plan, weigh-ins, and meals are still saved. Try again, or go back to Today."
      primaryLabel="Try again"
      onPrimary={() => (retry ?? reset)?.()}
    />
  );
}
