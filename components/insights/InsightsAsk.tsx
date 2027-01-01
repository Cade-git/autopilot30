"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { choose, serverAllows } from "@/lib/insights/choice";
import { isShow, optedOut } from "@/lib/insights/flag";
import { INSIGHTS_NOTICE } from "@/lib/insights/notice";

/** Asked before sign-up, and before anything is counted. Both answers are one tap and look the same. */
export function InsightsAsk() {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (optedOut() || isShow()) return;
    let here = true;
    let ready = false;
    // On a small phone it would lie over "Get Started", so there it waits until the page is scrolled.
    const look = () => { if (here && ready && (window.innerHeight >= 700 || window.scrollY > 160)) setShow(true); };
    void serverAllows().then((yes) => { ready = yes; look(); });
    window.addEventListener("scroll", look, { passive: true });
    return () => { here = false; window.removeEventListener("scroll", look); };
  }, []);
  if (!show) return null;
  async function answer(on: boolean) {
    setBusy(true);
    setError(!(await choose(on, true)));
    setBusy(false);
  }
  return (
    <section aria-label="Usage counts" className="fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))] z-30 mx-auto max-h-[60dvh] max-w-md animate-fade overflow-y-auto rounded-card border border-line bg-surface p-4 shadow-nav">
      {INSIGHTS_NOTICE.text.split(/\n+/).filter(Boolean).map((line, i) => <p key={i} className="mb-2 text-sm leading-5 text-ink">{line}</p>)}
      <Link href="/consumer-health-data" className="inline-flex min-h-11 items-center text-sm font-semibold text-link underline underline-offset-2">Consumer Health Data Privacy Policy</Link>
      {error && <p role="alert" className="pb-2 text-sm text-streak-dark">That didn&apos;t work. Check your connection and try again.</p>}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="md" disabled={busy} onClick={() => void answer(false)}>Don&apos;t allow</Button>
        <Button variant="outline" size="md" disabled={busy} onClick={() => void answer(true)}>Allow</Button>
      </div>
    </section>
  );
}
