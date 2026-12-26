"use client";

import { Cloud, CloudCheck, CloudOff, RefreshCw } from "lucide-react";
import { useApp } from "@/lib/store";
import type { SyncStatus } from "@/lib/store";

const LOOK: Record<SyncStatus, { icon: typeof Cloud; label: string; color: string }> = {
  synced: { icon: CloudCheck, label: "Synced to cloud", color: "text-action" },
  saving: { icon: RefreshCw, label: "Saving…", color: "text-muted" },
  waiting: { icon: CloudOff, label: "Saved on this device", color: "text-streak-dark" },
  local: { icon: Cloud, label: "On this device only", color: "text-muted" },
};

export function SyncState({ sample }: { sample: boolean }) {
  const app = useApp();
  const status = sample || !app.accountEmail ? "local" : app.syncStatus;
  const { icon: Icon, label, color } = LOOK[status];
  const detail =
    status === "waiting" ? "We'll send it as soon as we can connect."
    : status === "local" ? (sample ? "Demo data is never sent anywhere." : "Sign in to keep it on every device.")
    : app.lastSyncedAt ? `Last synced ${new Date(app.lastSyncedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}` : "Connecting";
  return (
    <div className="flex min-h-[52px] items-center gap-3 px-4 py-3" role="status">
      <Icon size={20} className={`shrink-0 ${color} ${status === "saving" ? "motion-safe:animate-spin" : ""}`} aria-hidden />
      <span className="min-w-0">
        <span className="block font-semibold">{label}</span>
        <span className="block text-sm text-muted">{detail}</span>
      </span>
    </div>
  );
}
