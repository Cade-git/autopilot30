"use client";

import { useState } from "react";
import { ReviewPromptHost } from "@/components/review/ReviewPromptHost";
import { UpdateBanner } from "@/components/UpdateBanner";
import { useSignedIn } from "@/components/site/SignedIn";
import { AppProvider, usedHere } from "@/lib/store";

/**
 * Store-backed chrome that the sales page only needs after first paint. A new visitor has no plan to load, so the
 * meal library waits until they open the app (the quiz loads it).
 */
export function LandingAppChrome() {
  const signedIn = useSignedIn();
  const [used] = useState(usedHere);
  return (
    <AppProvider unused={!signedIn && !used}>
      <UpdateBanner />
      <ReviewPromptHost />
    </AppProvider>
  );
}
