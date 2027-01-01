"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import type { TabPath } from "@/lib/ui/tabSwipe";
import { ScreenSkeleton } from "./ScreenSkeleton";

const loading = (pathname: TabPath) => function Loading() {
  return <ScreenSkeleton pathname={pathname} />;
};

/** The four tab screens, each downloaded once. The pager draws them, or their routes do when it is switched off. */
export const TAB_SCREENS: Record<TabPath, ComponentType> = {
  "/today": dynamic(() => import("@/components/screens/Today"), { loading: loading("/today") }),
  "/meals": dynamic(() => import("@/components/screens/Meals"), { loading: loading("/meals") }),
  "/groceries": dynamic(() => import("@/components/screens/Groceries"), { loading: loading("/groceries") }),
  "/progress": dynamic(() => import("@/components/screens/Progress"), { loading: loading("/progress") }),
};
