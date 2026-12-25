"use client";

import { motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { PRICE_USD } from "@/lib/config";
import { useApp } from "@/lib/store";
import { pressSpring, tap } from "./springs";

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
  const reduce = useReducedMotion();
  const base =
    "inline-flex min-h-14 items-center justify-center rounded-full px-7 text-[17px] font-bold tracking-[-0.01em]";
  return (
    <div className={className}>
      <div className="flex flex-col gap-3 sm:flex-row">
        <motion.button
          type="button"
          onClick={checkout}
          disabled={busy}
          whileTap={reduce ? undefined : tap}
          transition={pressSpring}
          className={`${base} ${onDark ? "bg-white text-ink" : "btn-action"}`}
        >
          {busy ? "Opening…" : `Get Instant Access for $${PRICE_USD}`}
        </motion.button>
        <motion.button
          type="button"
          onClick={startDemo}
          disabled={!state}
          whileTap={reduce ? undefined : tap}
          transition={pressSpring}
          className={`${base} ${onDark ? "border border-white/35 text-white hover:bg-white/10" : "btn-sheen border border-line text-ink"}`}
        >
          {state?.profile ? "Open my plan" : "Try Interactive Demo"}
        </motion.button>
      </div>
      <p className={`mt-3 text-sm ${onDark ? "text-white/70" : "text-muted"}`}>$24 once. No subscription.</p>
    </div>
  );
}
