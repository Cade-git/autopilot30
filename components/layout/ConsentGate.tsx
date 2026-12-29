"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import type { ReactNode } from "react";
import { agreePath, needsConsentRedirect } from "@/lib/consentGate";
import { demoSessionActive } from "@/lib/demoSession";
import { filmingSessionActive } from "@/lib/filming";
import { useApp } from "@/lib/store";

/** Sends a signed-in person with no consent row to /agree. Demo and film never take this path. */
export function ConsentGate({ children }: { children: ReactNode }) {
  const { checked, sessionKnown, accountUser, consented } = useApp();
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const demo = typeof window !== "undefined" && demoSessionActive();
  const filming = typeof window !== "undefined" && filmingSessionActive();

  useEffect(() => {
    if (!checked || !sessionKnown) return;
    if (!needsConsentRedirect({ pathname, signedIn: !!accountUser, consented, demo, filming })) return;
    router.replace(agreePath(pathname));
  }, [accountUser, checked, consented, demo, filming, pathname, router, sessionKnown]);

  return children;
}
