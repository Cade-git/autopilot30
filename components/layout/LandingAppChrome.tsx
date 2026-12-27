"use client";

import { ReviewPromptHost } from "@/components/review/ReviewPromptHost";
import { UpdateBanner } from "@/components/UpdateBanner";
import { AppProvider } from "@/lib/store";

/** Store-backed chrome that the sales page only needs after first paint. */
export function LandingAppChrome() {
  return (
    <AppProvider>
      <UpdateBanner />
      <ReviewPromptHost />
    </AppProvider>
  );
}
