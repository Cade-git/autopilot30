"use client";

import { useState } from "react";
import { NO_CONNECTION, useToast } from "@/components/ui/Toast";

/** Opens Stripe's page for the card and invoices, or with `cancel`, right on the cancel step. */
function PortalButton({ label, cancel, className }: { label: string; cancel: boolean; className?: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function open() {
    setBusy(true);
    const res = await fetch("/api/portal", { method: "POST", body: JSON.stringify({ cancel }) }).catch(() => null);
    if (res?.ok) return window.location.assign(((await res.json()) as { url: string }).url);
    setBusy(false);
    toast(res?.status === 404 ? "No subscription was found on this device." : NO_CONNECTION);
  }
  return <button type="button" className={className} disabled={busy} onClick={open}>{busy ? "Opening…" : label}</button>;
}

export function ManageSubscription({ className }: { className?: string }) {
  return (
    <>
      <PortalButton label="Card and invoices" cancel={false} className={className} />
      <PortalButton label="Cancel subscription" cancel className={className} />
    </>
  );
}
