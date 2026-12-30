"use client";

import { useEffect } from "react";
import { todayKey } from "@/lib/dates";
import { countStep, stepsFrom } from "@/lib/insights/funnel";
import { useApp } from "@/lib/store";

/** Counts the first meal eaten and the return a week later. */
export function PlanSteps() {
  const { state } = useApp();
  useEffect(() => {
    if (state) for (const step of stepsFrom(state, todayKey())) countStep(step);
  }, [state]);
  return null;
}
