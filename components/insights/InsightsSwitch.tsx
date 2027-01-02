"use client";

import { useEffect, useState } from "react";
import { useSignedIn } from "@/components/site/SignedIn";
import { SwitchRow } from "@/components/ui/Switch";
import { choose } from "@/lib/insights/choice";
import { insightsEnabled, isShow, optedOut } from "@/lib/insights/flag";
import { INSIGHTS_NOTICE } from "@/lib/insights/notice";
import { useChoice } from "./useChoice";

/** Change your mind at any time, with or without an account. Off deletes the steps that were stored. */
export function InsightsSwitch({ className = "" }: { className?: string }) {
  const choice = useChoice();
  const signedIn = useSignedIn();
  const [signal, setSignal] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => setSignal(optedOut()), []);
  if (!insightsEnabled() || choice === undefined || isShow()) return null;
  return (
    <section aria-label="Usage counts" className={className}>
      {signal ? (
        <p className="py-3 text-sm text-muted">Usage counts are off, because your browser sends Global Privacy Control.</p>
      ) : (
        <>
          <SwitchRow label="Allow usage counts" checked={!!choice?.on} onChange={(on) => void choose(on, !signedIn).then((ok) => setError(!ok))} />
          <details className="pb-3 text-sm text-muted">
            <summary className="flex min-h-11 cursor-pointer items-center font-medium">What this means</summary>
            {INSIGHTS_NOTICE.text.split(/\n+/).filter(Boolean).map((line, i) => <p key={i} className="mb-2">{line}</p>)}
          </details>
          {error && <p role="alert" className="pb-3 text-sm text-streak-dark">That didn&apos;t work. Check your connection and try again.</p>}
        </>
      )}
    </section>
  );
}
