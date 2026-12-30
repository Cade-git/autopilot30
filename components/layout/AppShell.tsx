"use client";

import type { ReactNode } from "react";
import { BottomNav } from "@/components/layout/BottomNav";
import { ConsentGate } from "@/components/layout/ConsentGate";
import { FirstLaunchWelcome } from "@/components/install/FirstLaunchWelcome";
import { InstallProvider } from "@/components/pwa/InstallProvider";
import { ReviewPromptHost } from "@/components/review/ReviewPromptHost";
import { RefCapture } from "@/components/share/RefCapture";
import { ToastProvider } from "@/components/ui/Toast";
import { UpdateBanner } from "@/components/UpdateBanner";
import { AppProvider } from "@/lib/store";

/** Full product chrome: store, install prompt, tabs, update banner, review card. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <AppProvider>
      <InstallProvider>
        <ToastProvider>
          <RefCapture />
          <ConsentGate>{children}</ConsentGate>
          <BottomNav />
          <UpdateBanner />
          <ReviewPromptHost />
          <FirstLaunchWelcome />
        </ToastProvider>
      </InstallProvider>
    </AppProvider>
  );
}
