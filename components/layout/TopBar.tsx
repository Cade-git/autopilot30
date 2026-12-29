"use client";

import { Settings, X } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const ShareTodayButton = dynamic(() => import("@/components/share/ShareTodayButton").then((mod) => mod.ShareTodayButton), {
  loading: () => <span className="size-11" aria-hidden />,
});
import { BrandMark } from "@/components/ui/BrandMark";
import { isDemo } from "@/lib/demo";
import { demoSessionActive } from "@/lib/demoSession";
import { APP_NAME } from "@/lib/config";
import { currentDayNumber } from "@/lib/plan";
import { useApp } from "@/lib/store";

export function TopBar() {
  const { state, today, updateSettings } = useApp();
  const onToday = usePathname() === "/today";
  const [scrolled, setScrolled] = useState(false);
  const [shareReady, setShareReady] = useState(false);

  useEffect(() => {
    const onScroll = (event?: Event) => {
      const pane = document.querySelector<HTMLElement>("[data-tab-pane][data-active='true']");
      const fromPane = event?.target instanceof HTMLElement && event.target.hasAttribute("data-tab-pane")
        ? event.target.scrollTop
        : pane?.scrollTop;
      const y = fromPane ?? (window.scrollY || document.documentElement.scrollTop);
      setScrolled(y > 8);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("scroll", onScroll, true);
    };
  }, [onToday]);

  useEffect(() => {
    setShareReady(true);
  }, []);
  if (!state?.profile) return null;
  const dayLabel = today ? `Day ${currentDayNumber(state.profile.startDate, today)} of 30` : null;
  return (
    <header data-scrolled={scrolled ? "true" : "false"} className="app-topbar sticky top-0 z-20 pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex min-h-14 max-w-xl items-center justify-between gap-2 px-5 lg:max-w-6xl lg:px-10">
        <p className="flex min-w-0 items-center gap-2 font-serif text-[17px] font-medium tracking-[-0.04em] sm:text-lg">
          <BrandMark className="size-7 lg:hidden" />
          <span className="shrink-0 lg:hidden">{APP_NAME}</span>
          {!onToday && dayLabel && (
            <span className="truncate font-sans text-xs font-normal tracking-normal text-muted sm:text-sm">
              {dayLabel}
            </span>
          )}
        </p>
        <div className="flex items-center gap-1">
        {state && (isDemo(state) || demoSessionActive()) && !state.settings.demoPillDismissed && (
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
        {onToday && (shareReady ? <ShareTodayButton iconOnly /> : <span className="size-11" aria-hidden />)}
        <Link href="/settings" aria-label="Settings" className="grid size-11 place-items-center rounded-full text-ink">
          <Settings size={22} strokeWidth={1.75} aria-hidden />
        </Link>
        </div>
      </div>
    </header>
  );
}
