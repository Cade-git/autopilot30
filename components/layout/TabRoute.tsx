"use client";

import dynamic from "next/dynamic";
import { isTabPagerEnabled } from "@/lib/flags";
import type { TabPath } from "@/lib/ui/tabSwipe";
// Named here so that the page's HTML asks for its screen straight away, whoever draws it.
import "./tabScreens";

/** Its own download, for when the pager is switched off. */
const RouteScreen = dynamic(() => import("./RouteScreen").then((mod) => mod.RouteScreen));

/** What a tab's own route draws: nothing while the pager shows the screen, and the screen itself without the pager. */
export function TabRoute({ tab }: { tab: TabPath }) {
  return isTabPagerEnabled() ? null : <RouteScreen tab={tab} />;
}
