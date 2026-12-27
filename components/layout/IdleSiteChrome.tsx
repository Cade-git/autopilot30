"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { afterIdle } from "@/lib/idle";

const RefCapture = dynamic(() => import("@/components/share/RefCapture").then((m) => m.RefCapture), { ssr: false });
const LandingAppChrome = dynamic(() => import("./LandingAppChrome").then((m) => m.LandingAppChrome), { ssr: false });

function captureReferral() {
  void import("@/lib/sharePlan").then((m) => m.captureRefFromSearch(window.location.search));
}

/** Non-critical sales-page work: referral capture, update banner, review card. */
export function IdleSiteChrome() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const start = () => setReady(true);
    const stopIdle = afterIdle(start);
    const onLeave = () => captureReferral();
    window.addEventListener("pointerdown", start, { once: true, capture: true });
    window.addEventListener("keydown", start, { once: true, capture: true });
    window.addEventListener("pagehide", onLeave);
    return () => {
      stopIdle();
      window.removeEventListener("pointerdown", start, true);
      window.removeEventListener("keydown", start, true);
      window.removeEventListener("pagehide", onLeave);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    captureReferral();
  }, [ready]);

  if (!ready) return null;
  return (
    <>
      <RefCapture />
      <LandingAppChrome />
    </>
  );
}
