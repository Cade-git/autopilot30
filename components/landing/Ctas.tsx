"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { PRICE_USD } from "@/lib/config";
import { useApp } from "@/lib/store";

export function useStartDemo() {
  const { startDemo } = useApp();
  const router = useRouter();
  return () => {
    startDemo();
    router.push("/today");
  };
}

export function Ctas() {
  const { state } = useApp();
  const startDemo = useStartDemo();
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

  return (
    <div className="space-y-3">
      <Button onClick={checkout} disabled={busy}>
        {busy ? "Opening…" : `Get Instant Access — $${PRICE_USD}`}
      </Button>
      <Button variant="outline" onClick={startDemo} disabled={!state}>Try Interactive Demo</Button>
      <p className="text-center text-sm text-muted">One-time payment. No subscription.</p>
    </div>
  );
}
