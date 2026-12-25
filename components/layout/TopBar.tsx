"use client";

import { X } from "lucide-react";
import { usePathname } from "next/navigation";
import { isDemo } from "@/lib/demo";
import { APP_NAME } from "@/lib/config";
import { currentDayNumber } from "@/lib/plan";
import { useApp } from "@/lib/store";

export function TopBar() {
  const { state, today, updateSettings } = useApp();
  const onToday = usePathname() === "/today"; // its heading already says the day
  if (!state?.profile) return null;
  return (
    <header className="mx-auto flex min-h-14 max-w-xl items-center justify-between gap-2 px-4 pt-[env(safe-area-inset-top)] lg:max-w-6xl lg:px-10">
      <p className="text-lg font-bold tracking-[-0.04em]">
        <span className="lg:hidden">{APP_NAME}</span>
        {!onToday && <span className="ml-2 text-sm font-normal tracking-normal text-muted lg:ml-0">Day {currentDayNumber(state.profile.startDate, today)} of 30</span>}
      </p>
      {isDemo(state) && !state.settings.demoPillDismissed && (
        <button
          type="button"
          onClick={() => updateSettings({ demoPillDismissed: true })}
          aria-label="Dismiss demo mode label"
          className="-mr-1 flex min-h-11 items-center px-1"
        >
          <span className="flex items-center gap-1 rounded-full bg-inset px-3 py-1 text-xs font-medium text-muted">
            Demo mode <X size={12} aria-hidden />
          </span>
        </button>
      )}
    </header>
  );
}
