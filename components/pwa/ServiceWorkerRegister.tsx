"use client";

import { useEffect } from "react";
import { afterIdle } from "@/lib/idle";

export function ServiceWorkerRegister() {
  useEffect(() => {
    // Production only: a cached app shell gets in the way of `npm run dev`.
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    return afterIdle(() => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Offline support is a bonus; the app works without it.
      });
    });
  }, []);
  return null;
}
