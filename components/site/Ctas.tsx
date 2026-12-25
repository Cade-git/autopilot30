"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { NO_CONNECTION, useToast } from "@/components/ui/Toast";
import { PRICE_USD } from "@/lib/config";
import { isDemo } from "@/lib/demo";
import { useApp } from "@/lib/store";
import type { AppState } from "@/lib/types";

export function useCheckout() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function checkout() {
    setBusy(true);
    try {
      const res = await fetch("/api/checkout", { method: "POST" });
      if (res.status === 503) {
        toast("Checkout isn't open yet. You can try the free demo.");
        setBusy(false);
        return;
      }
      if (!res.ok) throw new Error(`Checkout failed: ${res.status}`);
      const { url } = (await res.json()) as { url: string };
      window.location.assign(url);
    } catch {
      toast("Checkout didn't open. Please try again.");
      setBusy(false);
    }
  }
  return { checkout, busy };
}

export function useStartDemo() {
  const { startDemo } = useApp();
  const router = useRouter();
  const toast = useToast();
  return async () => {
    if (await startDemo()) router.push("/today");
    else toast(NO_CONNECTION);
  };
}

export function demoLabel(state: AppState | null, fresh: string) {
  if (!state?.profile || state.access === "none") return fresh;
  return isDemo(state) ? "Open the demo" : "Open my plan";
}

/** The same two actions, with the same names, everywhere on the page. */
export function Ctas({ className = "" }: { className?: string }) {
  const { state } = useApp();
  const { checkout, busy } = useCheckout();
  const startDemo = useStartDemo();
  const base = "inline-flex min-h-14 items-center justify-center rounded-full px-7 text-[17px] font-bold tracking-[-0.01em] press";
  return (
    <div className={className}>
      <div className="flex flex-col gap-3 sm:flex-row">
        <button type="button" onClick={checkout} disabled={busy} className={`${base} bg-action text-white glass-blue`}>
          {busy ? "Opening…" : `Get Instant Access for $${PRICE_USD}`}
        </button>
        <button type="button" onClick={startDemo} disabled={!state} className={`${base} glass glass-blur text-ink`}>
          {demoLabel(state, "Try the free demo")}
        </button>
      </div>
      <p className="mt-3 text-sm text-muted">One-time payment. No subscription. <Link href="/restore" className="underline underline-offset-2">Already bought it?</Link></p>
    </div>
  );
}
