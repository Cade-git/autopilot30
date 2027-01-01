"use client";

import { isTabPagerEnabled } from "@/lib/flags";
import type { TabPath } from "@/lib/ui/tabSwipe";
import { TAB_SCREENS } from "./tabScreens";

/** What a tab's own route draws: nothing while the pager shows the screen, and the screen itself without the pager. */
export function TabRoute({ tab }: { tab: TabPath }) {
  const Screen = TAB_SCREENS[tab];
  return isTabPagerEnabled() ? null : <Screen />;
}
