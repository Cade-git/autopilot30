"use client";

import { track } from "@vercel/analytics";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { useEffect } from "react";
import { cleanUrl } from "@/lib/insights/clean";
import { startSending } from "@/lib/insights/funnel";

const clean = <T extends { url: string }>(event: T): T => ({ ...event, url: cleanUrl(event.url) });

export default function Counters() {
  // Runs after the two below have set their cleaning, so no step can leave with a full address.
  useEffect(() => startSending((step) => track(step)), []);
  return (
    <>
      <Analytics mode="production" beforeSend={clean} />
      <SpeedInsights beforeSend={clean} />
    </>
  );
}
