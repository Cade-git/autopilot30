"use client";

import { createContext, useContext } from "react";
import type { TabPath } from "@/lib/ui/tabSwipe";

/** Which tab a screen is being drawn for, when the pager keeps it alive. The address may name another tab. */
export const TabPaneContext = createContext<TabPath | null>(null);
export const useTabPane = () => useContext(TabPaneContext);
