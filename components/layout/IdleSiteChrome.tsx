"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useSignedIn } from "@/components/site/SignedIn";
import { STORAGE_KEY } from "@/lib/config";
import { afterIdle } from "@/lib/idle";

const LandingAppChrome = dynamic(() => import("./LandingAppChrome").then((m) => m.LandingAppChrome), { ssr: false });

function appUsedHere(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

/**
 * Non-critical sales-page work for somebody who uses the app: update banner and review card. A new visitor has no use
 * for either, so their phone never downloads the app's store for them. Referral capture stays eager.
 */
export function IdleSiteChrome() {
  const signedIn = useSignedIn();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!signedIn && !appUsedHere()) return;
    const start = () => setReady(true);
    const stopIdle = afterIdle(start);
    window.addEventListener("pointerdown", start, { once: true, capture: true });
    window.addEventListener("keydown", start, { once: true, capture: true });
    return () => {
      stopIdle();
      window.removeEventListener("pointerdown", start, true);
      window.removeEventListener("keydown", start, true);
    };
  }, [signedIn]);

  if (!ready) return null;
  return <LandingAppChrome />;
}
