"use client";

import { Suspense } from "react";
import type { TabPath } from "@/lib/ui/tabSwipe";
import { ScreenSkeleton } from "./ScreenSkeleton";
import { TAB_SCREENS } from "./tabScreens";

/** A tab's screen, drawn by its own route. Only with the pager switched off. */
export function RouteScreen({ tab }: { tab: TabPath }) {
  const Screen = TAB_SCREENS[tab];
  return (
    <Suspense fallback={<ScreenSkeleton pathname={tab} />}>
      <Screen />
    </Suspense>
  );
}
