"use client";

import { Download } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { buildExport, exportFile } from "@/lib/logic/exportData";
import { useApp } from "@/lib/store";

interface FileText { name: string; type: string; text: string }

/** On a phone the share sheet offers "Save to Files", which works inside an installed app too. Elsewhere it downloads. */
async function hand(file: FileText) {
  const real = new File([file.text], file.name, { type: file.type.split(";")[0] });
  if (window.matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [real] })) {
    try {
      await navigator.share({ files: [real], title: file.name });
      return;
    } catch (error) {
      if ((error as Error).name === "AbortError") return; // closed the share sheet
    }
  }
  const url = URL.createObjectURL(real);
  const link = Object.assign(document.createElement("a"), { href: url, download: file.name });
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function DataExport({ sample }: { sample: boolean }) {
  const app = useApp();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const signedIn = !sample && !!app.accountEmail;

  async function run(format: "json" | "csv") {
    if (!app.state) return;
    setBusy(true);
    try {
      if (!signedIn) {
        const source = sample ? "Demo data, on this device only" : "This device";
        return await hand(exportFile(buildExport(app.state, source, new Date().toISOString()), format));
      }
      await app.syncNow(); // so the file has the last tap in it
      const res = await fetch(`/api/export?format=${format}`, { cache: "no-store" });
      if (!res.ok) return toast(res.status === 429 ? "Too many exports. Try again in a minute." : "Couldn't reach your account. Try again in a moment.");
      const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? `easylean-data.${format}`;
      // Not res.text(): that would drop the mark Excel needs.
      const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(await res.arrayBuffer());
      await hand({ name, type: res.headers.get("content-type") ?? "text/plain", text });
    } catch {
      toast("Couldn't reach your account. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="px-4 py-3">
      <p className="font-semibold">Export my data</p>
      <p className="mt-0.5 text-sm text-muted">
        {signedIn ? "Straight from your account in the cloud: meals, steps, weight, water, recipes and settings." : sample ? "The demo's sample data. Your own is saved to your account once you sign in." : "What is saved on this device."}
      </p>
      <div className="mt-3 space-y-2">
        {([["json", "Export My Data (JSON)"], ["csv", "Spreadsheet (CSV)"]] as const).map(([format, label]) => (
          <button key={format} type="button" disabled={busy} onClick={() => void run(format)} className="btn-sheen inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-semibold text-action disabled:text-muted">
            <Download size={16} aria-hidden /> {label}
          </button>
        ))}
      </div>
    </div>
  );
}
