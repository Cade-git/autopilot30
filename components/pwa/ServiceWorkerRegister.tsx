"use client";

import { useEffect } from "react";
import { afterIdle } from "@/lib/idle";
import { loadedBuildFiles } from "@/lib/loadedFiles";

export function ServiceWorkerRegister() {
  useEffect(() => {
    // Production only: a cached app shell gets in the way of `npm run dev`.
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    // A first visit: the worker starts after this page, so it never saw what the page loaded. Once it takes over,
    // it is told, or the page would not open offline until it had been opened a second time.
    const tell = () => {
      const files = loadedBuildFiles(performance.getEntriesByType("resource"), window.location.origin);
      if (files.length) navigator.serviceWorker.controller?.postMessage({ type: "KEEP_FILES", files });
    };
    const first = !navigator.serviceWorker.controller;
    if (first) navigator.serviceWorker.addEventListener("controllerchange", tell, { once: true });
    const stop = afterIdle(() => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Offline support is a bonus; the app works without it.
      });
    });
    return () => {
      stop();
      navigator.serviceWorker.removeEventListener("controllerchange", tell);
    };
  }, []);
  return null;
}
