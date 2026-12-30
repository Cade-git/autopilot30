"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { postJson } from "@/lib/api";
import { CONSENT_VERSION } from "@/lib/consentVersion";
import { isRecipeVideoPublicEnabled } from "@/lib/recipePhoto";
import { useApp } from "@/lib/store";

/** Exact re-consent copy shown before the first AI recipe import after a privacy version bump. */
export function ImportConsentPrompt({ onAgreed, onNotNow }: { onAgreed: () => void; onNotNow: () => void }) {
  const { markCurrentConsented, refreshAccount } = useApp();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!agreed || busy) return;
    setBusy(true);
    setError(null);
    const { status } = await postJson("/api/auth/agree", { agreed: true, consentVersion: CONSENT_VERSION });
    if (status !== 200) {
      setBusy(false);
      setError("That didn't work just now. Check your connection and try again.");
      return;
    }
    markCurrentConsented();
    await refreshAccount();
    onAgreed();
  }

  return (
    <Sheet title="Updated Terms and Privacy Policy" onClose={onNotNow}>
      <div className="space-y-4">
        <p className="text-sm leading-6 text-ink">
          {isRecipeVideoPublicEnabled()
            ? "Recipe import can send photos, pasted text, and website text to Anthropic, or to Google if Anthropic is not set up or Gemini is selected instead. Videos, including their sound, YouTube links, and TikTok captions go only to Google. We currently use Google's unpaid Gemini API service, so Google may use the content we send to improve its products, and human reviewers may read it."
            : "Recipe import can send photos, pasted text, and website text to Anthropic, or to Google if Anthropic is not set up or Gemini is selected instead. We currently use Google's unpaid Gemini API service, so Google may use the content we send to improve its products, and human reviewers may read it."}
        </p>
        <label className="flex min-h-11 cursor-pointer items-start gap-3 text-left text-sm leading-5 text-ink">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-0.5 size-5 shrink-0 accent-[rgb(var(--action))]"
          />
          <span>
            I agree to the updated{" "}
            <a href="/terms" target="_blank" rel="noopener" className="font-semibold text-link underline underline-offset-2">Terms of Service</a>
            {" "}and{" "}
            <a href="/privacy" target="_blank" rel="noopener" className="font-semibold text-link underline underline-offset-2">Privacy Policy</a>
            , including the recipe import processing described above.
          </span>
        </label>
        {error && <p role="alert" className="text-sm text-streak-dark">{error}</p>}
        <Button type="button" disabled={busy || !agreed} aria-disabled={busy || !agreed} onClick={() => void submit()}>
          Agree and continue
        </Button>
        <Button type="button" variant="neutral" onClick={onNotNow}>
          Not now
        </Button>
      </div>
    </Sheet>
  );
}
