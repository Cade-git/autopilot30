"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { PRICE_USD } from "@/lib/config";
import { useApp } from "@/lib/store";

export function useCheckout() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function checkout() {
    setBusy(true);
    try {
      const res = await fetch("/api/checkout", { method: "POST" });
      if (!res.ok) throw new Error(`Checkout failed: ${res.status}`);
      const { url } = (await res.json()) as { url: string };
      // Stripe will return an absolute URL; the stub returns a local path.
      if (url.startsWith("/")) router.push(url);
      else window.location.assign(url);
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
  return () => {
    startDemo();
    router.push("/today");
  };
}

/** The same two actions, with the same names, everywhere on the page. */
export function Ctas({ onDark = false, className = "" }: { onDark?: boolean; className?: string }) {
  const { state } = useApp();
  const { checkout, busy } = useCheckout();
  const startDemo = useStartDemo();
  const base = "inline-flex min-h-14 items-center justify-center rounded-full px-7 text-[17px] font-bold tracking-[-0.01em] transition-[background-color,transform] active:scale-[0.98]";
  return (
    <div className={className}>
      <div className="flex flex-col gap-3 sm:flex-row">
        <button type="button" onClick={checkout} disabled={busy} className={`${base} ${onDark ? "bg-brand text-pine hover:bg-[#34CB9A]" : "bg-action text-white hover:bg-action-dark"}`}>
          {busy ? "Opening…" : `Get Instant Access for $${PRICE_USD}`}
        </button>
        <button type="button" onClick={startDemo} disabled={!state} className={`${base} border ${onDark ? "border-white/35 text-white hover:bg-white/10" : "border-line bg-white text-ink hover:bg-inset"}`}>
          {state?.profile ? "Open my plan" : "Try the free demo"}
        </button>
      </div>
      <p className={`mt-3 text-sm ${onDark ? "text-white/70" : "text-muted"}`}>One-time payment. No subscription.</p>
    </div>
  );
}
