"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useSignedIn } from "@/components/site/SignedIn";
import { afterIdle } from "@/lib/idle";
import { insightsEnabled, optedOut } from "@/lib/insights/flag";
import { countStep } from "@/lib/insights/funnel";
import { listenForErrors } from "@/lib/insights/report";

const Counters = dynamic(() => import("./Counters"), { ssr: false });

/** Visit counts, speed and errors. Loads after the page is up, so nobody waits for it. */
export function Insights() {
  const [on, setOn] = useState(false);
  const signedIn = useSignedIn();
  const pathname = usePathname();

  useEffect(() => {
    if (!insightsEnabled() || optedOut()) return;
    listenForErrors();
    // Google sends new people back here with this mark (see app/api/auth/callback).
    if (new URLSearchParams(window.location.search).get("joined") === "1") countStep("Sign Up");
    return afterIdle(() => setOn(true));
  }, []);

  useEffect(() => {
    if (pathname === "/" && !signedIn) countStep("Landing");
  }, [pathname, signedIn]);

  return on ? <Counters /> : null;
}
