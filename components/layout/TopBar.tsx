"use client";

import { X } from "lucide-react";
import { APP_NAME, DEMO_MODE } from "@/lib/config";
import { currentDayNumber } from "@/lib/plan";
import { useApp } from "@/lib/store";

export function TopBar() {
  const { state, today, updateSettings } = useApp();
  if (!state?.profile) return null;
  return (
    <header className="flex min-h-14 items-center justify-between gap-2 px-4 pt-[env(safe-area-inset-top)]">
      <p className="text-sm font-bold">
        {APP_NAME}
        <span className="ml-2 font-normal text-muted">Day {currentDayNumber(state.profile.startDate, today)} of 30</span>
      </p>
      {DEMO_MODE && !state.settings.demoPillDismissed && (
        <button
          type="button"
          onClick={() => updateSettings({ demoPillDismissed: true })}
          aria-label="Dismiss demo mode label"
          className="-mr-1 flex min-h-11 items-center px-1"
        >
          <span className="flex items-center gap-1 rounded-full bg-slate-200 px-3 py-1 text-xs font-medium text-slate-600">
            Demo mode <X size={12} aria-hidden />
          </span>
        </button>
      )}
    </header>
  );
}
