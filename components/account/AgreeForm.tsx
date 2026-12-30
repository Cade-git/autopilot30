"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Clickwrap } from "@/components/legal/Clickwrap";
import { BrandMark } from "@/components/ui/BrandMark";
import { Button } from "@/components/ui/Button";
import { postJson } from "@/lib/api";
import { clickwrapReady } from "@/lib/clickwrap";
import { CONSENT_VERSION } from "@/lib/consentVersion";
import { ELIGIBILITY_NOTE } from "@/lib/config";
import { countStep } from "@/lib/insights/funnel";
import { agreeDestination } from "@/lib/consentGate";
import { hasCompletedQuiz, hasPendingQuiz } from "@/lib/onboardingGate";
import { useApp } from "@/lib/store";
import { problemText } from "./SignInForm";

export function AgreeForm({ next }: { next: string | null }) {
  const router = useRouter();
  const { markConsented, refreshAccount } = useApp();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigated = useRef(false);
  const ready = clickwrapReady(agreed);

  async function submit() {
    if (!ready || busy || navigated.current) return;
    setBusy(true);
    setError(null);
    const { status, data } = await postJson("/api/auth/agree", { agreed, consentVersion: CONSENT_VERSION });
    if (status !== 200) {
      setBusy(false);
      setError(problemText(data.error));
      return;
    }
    markConsented();
    const latest = await refreshAccount();
    if (navigated.current) return;
    navigated.current = true;
    // An account that already has a plan is only agreeing again.
    if (!hasCompletedQuiz(latest)) countStep("Sign Up");
    const hasPlan = hasCompletedQuiz(latest) || hasPendingQuiz();
    router.replace(agreeDestination({ hasPlan, next }));
  }

  async function leave() {
    await postJson("/api/auth/signout");
    window.location.assign("/signin");
  }

  return (
    <>
      <BrandMark className="mb-4 size-10 rounded-lg" />
      <h1 className="text-[32px] font-extrabold leading-tight">Agree to continue</h1>
      <p className="mb-6 mt-2 text-muted">Please confirm the Terms and Privacy Policy before EasyLean opens.</p>
      <div className="mb-4">
        <p className="mb-3 text-sm font-semibold">{ELIGIBILITY_NOTE}.</p>
        <Clickwrap checked={agreed} onChange={setAgreed} />
      </div>
      {error && <p role="alert" className="mb-3 text-sm text-streak-dark">{error}</p>}
      <Button type="button" disabled={busy || !ready} aria-disabled={busy || !ready} onClick={() => void submit()}>
        {busy ? "One moment…" : ready ? "Agree and continue" : "Agree to continue"}
      </Button>
      <div className="mt-3 flex justify-center">
        <button type="button" className="min-h-11 px-2 font-semibold text-action" onClick={() => void leave()}>
          Sign out
        </button>
      </div>
    </>
  );
}
