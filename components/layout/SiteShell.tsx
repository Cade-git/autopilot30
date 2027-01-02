"use client";

import type { ReactNode } from "react";
import { DeletedNotice } from "@/components/account/DeletedNotice";
import { IdleSiteChrome } from "@/components/layout/IdleSiteChrome";
import { RefCapture } from "@/components/share/RefCapture";
import { MotionProvider } from "@/components/ui/motion";
import { ToastProvider } from "@/components/ui/Toast";

/** Sales and legal pages: referral capture now, app store and banners after idle. */
export function SiteShell({ children }: { children: ReactNode }) {
  return (
    <MotionProvider>
      <ToastProvider>
        <RefCapture />
        <DeletedNotice />
        {children}
        <IdleSiteChrome />
      </ToastProvider>
    </MotionProvider>
  );
}
