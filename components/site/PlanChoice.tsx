"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import type { PlanInterval } from "./pricing";

const PlanContext = createContext<{ interval: PlanInterval; setInterval: (interval: PlanInterval) => void } | null>(null);

export function PlanProvider({ children }: { children: ReactNode }) {
  const [interval, setInterval] = useState<PlanInterval>("yearly");
  const value = useMemo(() => ({ interval, setInterval }), [interval]);
  return <PlanContext.Provider value={value}>{children}</PlanContext.Provider>;
}

export function usePlanChoice() {
  const ctx = useContext(PlanContext);
  if (!ctx) throw new Error("usePlanChoice needs PlanProvider");
  return ctx;
}
