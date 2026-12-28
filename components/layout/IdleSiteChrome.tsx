"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { afterIdle } from "@/lib/idle";

const LandingAppChrome = dynamic(() => import("./LandingAppChrome").then((m) => m.LandingAppChrome), { ssr: false });

/** Non-critical sales-page work: update banner and review card. Referral capture stays eager. */
export function IdleSiteChrome() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const start = () => setReady(true);
    const stopIdle = afterIdle(start);
    window.addEventListener("pointerdown", start, { once: true, capture: true });
    window.addEventListener("keydown", start, { once: true, capture: true });
    return () => {
      stopIdle();
      window.removeEventListener("pointerdown", start, true);
      window.removeEventListener("keydown", start, true);
    };
  }, []);

  if (!ready) return null;
  return <LandingAppChrome />;
}
