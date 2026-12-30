"use client";

import { useState } from "react";
import { NO_CONNECTION, useToast } from "@/components/ui/Toast";
import { downloadMyData } from "@/lib/downloadData";

/** One row in Settings: everything we store for this account, as a JSON file. */
export function DownloadData({ className }: { className: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function download() {
    setBusy(true);
    const result = await downloadMyData();
    setBusy(false);
    if (result === "done") toast("Your data file is ready.");
    if (result === "slow_down") toast("You've downloaded your data several times. Try again in an hour.");
    if (result === "failed") toast(NO_CONNECTION);
  }
  return (
    <button type="button" disabled={busy} onClick={() => void download()} className={className}>
      {busy ? "Preparing your data…" : "Download my data"}
    </button>
  );
}
