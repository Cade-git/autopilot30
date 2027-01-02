"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { TabPath } from "@/lib/ui/tabSwipe";

/**
 * The four tab screens, each downloaded once. The pager draws them, or their routes do when it is switched off.
 * Whoever draws one puts the outline around it. Named here, the outline would be downloaded twice: with the page and
 * with the app.
 */
export const TAB_SCREENS: Record<TabPath, ComponentType> = {
  "/today": dynamic(() => import("@/components/screens/Today")),
  "/meals": dynamic(() => import("@/components/screens/Meals")),
  "/groceries": dynamic(() => import("@/components/screens/Groceries")),
  "/progress": dynamic(() => import("@/components/screens/Progress")),
};
