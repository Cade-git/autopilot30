"use client";

import { Smartphone, X } from "lucide-react";
import { APP_NAME } from "@/lib/config";
import { useInstall } from "./InstallProvider";

export function InstallBanner({ onDismiss }: { onDismiss: () => void }) {
  const { installed, openGuide } = useInstall();
  if (installed) return null;
  return (
    <div className="flex items-center rounded-card border border-line bg-white pl-4 shadow-card">
      <button type="button" onClick={openGuide} className="flex min-h-14 flex-1 items-center gap-3 text-left text-sm font-medium">
        <Smartphone size={20} className="shrink-0 text-brand" aria-hidden />
        Add {APP_NAME} to your home screen
      </button>
      <button type="button" onClick={onDismiss} aria-label="Dismiss" className="grid size-11 place-items-center text-muted">
        <X size={18} aria-hidden />
      </button>
    </div>
  );
}
