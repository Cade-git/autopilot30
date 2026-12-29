"use client";

import { createContext, useContext } from "react";

export const TabPaneContext = createContext<{ path: string } | null>(null);

export function useTabPane() {
  return useContext(TabPaneContext);
}
