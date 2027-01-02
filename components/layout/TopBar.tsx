"use client";

import { Settings, X } from "lucide-react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { BrandMark } from "@/components/ui/BrandMark";
import { isDemo } from "@/lib/demo";
import { demoSessionActive } from "@/lib/demoSession";
import { APP_NAME } from "@/lib/config";
import { currentDayNumber } from "@/lib/plan";
import { useApp } from "@/lib/store";
import { useWarmTabs } from "@/lib/ui/warmTabs";
import { pageWidth } from "./ScreenSkeleton";
import { WarmLink } from "./WarmLink";
import { useTabPane } from "./tabPane";

/** Only Today has it, so the other tabs don't load it. */
const ShareTodayButton = dynamic(() => import("@/components/share/ShareTodayButton").then((mod) => mod.ShareTodayButton), {
  loading: () => <span className="size-11" aria-hidden />,
});

export function TopBar() {
  const { state, today, updateSettings } = useApp();
  const pathname = usePathname();
  const screen = useTabPane() ?? pathname;
  const onToday = screen === "/today";
  const warm = useWarmTabs(pathname);
  if (!state?.profile) return null;
  return (
    <header className="app-topbar sticky top-0 z-20 border-b border-line pt-[env(safe-area-inset-top)]">
      <div className={`${pageWidth(screen)} flex min-h-14 items-center justify-between gap-2`}>
        <p className="flex min-w-0 items-center gap-2 font-serif text-[17px] font-medium tracking-[-0.04em] sm:text-lg">
          <BrandMark className="size-7 lg:hidden" />
          <span className="shrink-0 lg:hidden">{APP_NAME}</span>
          {!onToday && (
            <span className="truncate font-sans text-xs font-normal tracking-normal text-muted sm:text-sm">
              Day {currentDayNumber(state.profile.startDate, today)} of 30
            </span>
          )}
        </p>
        <div className="flex items-center gap-1">
        {(isDemo(state) || demoSessionActive()) && !state.settings.demoPillDismissed && (
          <button
            type="button"
            onClick={() => updateSettings({ demoPillDismissed: true })}
            aria-label="Dismiss demo mode label"
            className="-mr-1 flex min-h-11 shrink-0 items-center px-1"
          >
            <span className="flex items-center gap-1 whitespace-nowrap rounded-full bg-inset px-2.5 py-1 text-xs font-medium text-muted sm:px-3">
              Demo mode <X size={12} aria-hidden />
            </span>
          </button>
        )}
        {onToday && <ShareTodayButton iconOnly />}
        <WarmLink href="/settings" warm={warm.includes("/settings")} aria-label="Settings" className="grid size-11 place-items-center rounded-full text-ink">
          <Settings size={20} aria-hidden />
        </WarmLink>
        </div>
      </div>
    </header>
  );
}
