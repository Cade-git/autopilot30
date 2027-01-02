"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { isSitePath } from "@/lib/idle";
import { SiteShell } from "./SiteShell";
// Every page loads its error screens, and the app loads them again. Named here, they and the links in them come once.
import "./RecoveryScreen";

const AppShell = dynamic(() => import("./AppShell").then((m) => m.AppShell));

/** Keep the product store and Motion chrome off the first landing-page download. */
export function RouteProviders({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "";
  if (isSitePath(pathname)) return <SiteShell>{children}</SiteShell>;
  return <AppShell>{children}</AppShell>;
}
