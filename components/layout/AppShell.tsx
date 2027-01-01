"use client";

import type { ReactNode } from "react";
import { PlanSteps } from "@/components/insights/lazy";
import { BottomNav } from "@/components/layout/BottomNav";
import { ConsentGate } from "@/components/layout/ConsentGate";
import { OwnerCheckRetry } from "@/components/layout/OwnerCheckRetry";
import { InstallProvider } from "@/components/pwa/InstallProvider";
import { ReviewPromptHost } from "@/components/review/ReviewPromptHost";
import { RefCapture } from "@/components/share/RefCapture";
import { MotionProvider } from "@/components/ui/motion";
import { ToastProvider } from "@/components/ui/Toast";
import { UpdateBanner } from "@/components/UpdateBanner";
import { isTabPagerEnabled } from "@/lib/flags";
import { AppProvider } from "@/lib/store";
import { TabPager } from "./TabPager";

/** Full product chrome: store, install prompt, tabs, update banner, review card. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <MotionProvider>
      <AppProvider>
        <OwnerCheckRetry />
        {/* Toasts outside: the install guide says so when it can't load. */}
        <ToastProvider>
          <InstallProvider>
            <RefCapture />
            <ConsentGate>{isTabPagerEnabled() ? <TabPager>{children}</TabPager> : children}</ConsentGate>
            <BottomNav />
            <UpdateBanner />
            <ReviewPromptHost />
            <PlanSteps />
          </InstallProvider>
        </ToastProvider>
      </AppProvider>
    </MotionProvider>
  );
}
