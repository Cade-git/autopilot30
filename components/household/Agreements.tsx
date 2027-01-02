"use client";

import { useState } from "react";
import { Clickwrap } from "@/components/legal/Clickwrap";
import { Button } from "@/components/ui/Button";
import { postJson } from "@/lib/api";
import { clickwrapReady } from "@/lib/clickwrap";
import { ELIGIBILITY_NOTE } from "@/lib/config";
import { CONSENT_VERSION } from "@/lib/consentVersion";
import { useApp } from "@/lib/store";

/** For somebody who agreed to older Terms: households need the current ones. The rest of the app doesn't ask again. */
export function TermsGate({ onAgreed }: { onAgreed?: () => void }) {
  const { markCurrentConsented } = useApp();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function submit() {
    if (!clickwrapReady(agreed) || busy) return;
    setBusy(true);
    setError(false);
    const { status } = await postJson("/api/auth/agree", { agreed: true, consentVersion: CONSENT_VERSION });
    setBusy(false);
    if (status !== 200) return setError(true);
    markCurrentConsented();
    onAgreed?.();
  }
  return (
    <section aria-label="Updated Terms and Privacy Policy" className="space-y-3">
      <h2 className="text-base font-semibold">Updated Terms and Privacy Policy</h2>
      <p className="text-sm font-semibold">{ELIGIBILITY_NOTE}.</p>
      <Clickwrap checked={agreed} onChange={setAgreed} />
      {error && <p role="alert" className="text-sm text-streak-dark">That didn&apos;t work just now. Check your connection and try again.</p>}
      <Button type="button" disabled={busy || !agreed} onClick={() => void submit()}>{busy ? "One moment…" : "Agree and continue"}</Button>
    </section>
  );
}

/** A box that starts empty. Nothing goes on without it. */
export function AgreeBox({ checked, onChange, children }: { checked: boolean; onChange: (next: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1 text-left text-sm leading-5 text-ink">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[rgb(var(--action))]" />
      <span className="min-w-0">{children}</span>
    </label>
  );
}

/** Legal's text, one paragraph per line. */
export function NoticeText({ text }: { text: string }) {
  return <div className="space-y-2 text-sm leading-5 text-muted">{text.split(/\n+/).filter(Boolean).map((line, i) => <p key={i}>{line}</p>)}</div>;
}
