"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

/**
 * Nothing of the counting is downloaded unless it is switched on, and then only once the page is up. The check is written
 * out in front of each part, so that the build leaves the parts out.
 */
const LazyInsights = process.env.NEXT_PUBLIC_INSIGHTS_ENABLED === "true" ? dynamic(() => import("./Insights").then((m) => m.Insights), { ssr: false }) : null;
const LazyPlanSteps = process.env.NEXT_PUBLIC_INSIGHTS_ENABLED === "true" ? dynamic(() => import("./PlanSteps").then((m) => m.PlanSteps), { ssr: false }) : null;
const LazySwitch = process.env.NEXT_PUBLIC_INSIGHTS_ENABLED === "true" ? dynamic(() => import("./InsightsSwitch").then((m) => m.InsightsSwitch), { ssr: false }) : null;

export function Insights() {
  // Google sends new people back with this mark (see app/api/auth/callback). Read now: the next screen replaces the address.
  const [joined] = useState(() => !!LazyInsights && typeof window !== "undefined" && new URLSearchParams(window.location.search).get("joined") === "1");
  return LazyInsights ? <LazyInsights joined={joined} /> : null;
}

export const PlanSteps = () => (LazyPlanSteps ? <LazyPlanSteps /> : null);

export const InsightsSwitch = ({ className }: { className?: string }) => (LazySwitch ? <LazySwitch className={className} /> : null);
