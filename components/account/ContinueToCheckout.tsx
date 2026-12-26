"use client";

import { useCallback, useState } from "react";
import { Clickwrap } from "@/components/legal/Clickwrap";
import { Button } from "@/components/ui/Button";
import { postJson } from "@/lib/api";
import { clickwrapReady, REFUND_PROMISE } from "@/lib/clickwrap";
import type { BillingPlan } from "@/lib/config";

/** After sign-in, confirm the agreement, then open the payment page. */
export function ContinueToCheckout({ interval }: { interval: BillingPlan }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const ready = clickwrapReady(agreed);

  const go = useCallback(async () => {
    if (!clickwrapReady(agreed)) return;
    setBusy(true);
    const { status, data } = await postJson("/api/checkout", { interval });
    if (status === 200 && typeof data.url === "string") return window.location.assign(data.url);
    setBusy(false);
    setProblem(status === 503 ? "You're signed in, but checkout isn't open yet." : "You're signed in, but the payment page didn't open.");
  }, [agreed, interval]);

  return (
    <>
      <h1 className="text-[32px] font-extrabold leading-tight">Start your plan</h1>
      <p className="mb-4 mt-2 text-muted">You're signed in. Confirm the agreement, then continue to checkout.</p>
      <Clickwrap checked={agreed} onChange={setAgreed} />
      <p className="mb-4 mt-3 text-sm text-muted">{REFUND_PROMISE}</p>
      {problem && <p role="alert" className="mb-4 rounded-2xl border border-line bg-pale px-4 py-3 text-center text-sm leading-snug">{problem}</p>}
      <Button disabled={!ready || busy} aria-disabled={!ready || busy} onClick={() => { setProblem(null); void go(); }}>
        {busy ? "Opening…" : ready ? "Continue to checkout" : "Agree to continue"}
      </Button>
    </>
  );
}
