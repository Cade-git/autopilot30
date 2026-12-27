"use client";

import type { ReactNode } from "react";
import { IdleSiteChrome } from "@/components/layout/IdleSiteChrome";
import { ToastProvider } from "@/components/ui/Toast";

/** Sales and legal pages: toasts now, app store and banners after idle. */
export function SiteShell({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      {children}
      <IdleSiteChrome />
    </ToastProvider>
  );
}
