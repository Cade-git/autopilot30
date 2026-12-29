"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { BottomNav } from "@/components/layout/BottomNav";
import { ConsentGate } from "@/components/layout/ConsentGate";
import { TabShell } from "@/components/layout/TabShell";
import { InstallProvider } from "@/components/pwa/InstallProvider";

import { RefCapture } from "@/components/share/RefCapture";
import { ToastProvider } from "@/components/ui/Toast";
import { UpdateBanner } from "@/components/UpdateBanner";
import { AppProvider } from "@/lib/store";

const ReviewPromptHost = dynamic(() => import("@/components/review/ReviewPromptHost").then((mod) => mod.ReviewPromptHost));

/** Full product chrome: store, install prompt, tabs, update banner, review card. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <AppProvider>
      <InstallProvider>
        <ToastProvider>
          <RefCapture />
          <ConsentGate>
            <TabShell>{children}</TabShell>
          </ConsentGate>
          <BottomNav />
          <UpdateBanner />
          <ReviewPromptHost />
        </ToastProvider>
      </InstallProvider>
    </AppProvider>
  );
}
