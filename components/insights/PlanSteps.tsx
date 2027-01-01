"use client";

import { useEffect } from "react";
import { todayKey } from "@/lib/dates";
import { settleChoice } from "@/lib/insights/choice";
import { countStep, stepsFrom, tieToAccount } from "@/lib/insights/funnel";
import { useApp } from "@/lib/store";
import { useChoice } from "./useChoice";

/** Counts the first active day and the return a week later, and ties earlier steps to the account. */
export function PlanSteps() {
  const { state, accountUser } = useApp();
  const choice = useChoice();
  const on = choice?.on;
  useEffect(() => {
    if (state && on) for (const step of stepsFrom(state, todayKey())) countStep(step);
  }, [on, state]);
  useEffect(() => {
    if (accountUser && choice?.guest) settleChoice();
  }, [accountUser, choice?.guest]);
  useEffect(() => {
    if (accountUser && on) void tieToAccount(accountUser);
  }, [accountUser, on]);
  return null;
}
