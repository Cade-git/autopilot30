"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useSignedIn } from "@/components/site/SignedIn";
import { afterIdle } from "@/lib/idle";
import { mayCount, retell, serverAllows } from "@/lib/insights/choice";
import { insightsEnabled } from "@/lib/insights/flag";
import { countStep, startSending } from "@/lib/insights/funnel";
import { listenForErrors } from "@/lib/insights/report";
import { InsightsAsk } from "./InsightsAsk";
import { useChoice } from "./useChoice";

const Counters = dynamic(() => import("./Counters"), { ssr: false });

/** Visit counts, speed and errors, for people who allowed them. Loads after the page is up, so nobody waits for it. */
export function Insights({ joined }: { joined: boolean }) {
  const [on, setOn] = useState(false);
  const signedIn = useSignedIn();
  const pathname = usePathname();
  const choice = useChoice();
  const said = choice?.on;
  const mark = useRef(joined);

  useEffect(() => { void retell(); }, []);

  useEffect(() => {
    if (choice === undefined) return;
    // Only with the answer they came back with. Somebody who allows it later didn't just sign up.
    if (choice?.on && mark.current) countStep("Sign Up");
    mark.current = false;
  }, [choice]);

  useEffect(() => {
    if (!said || !mayCount()) return;
    let here = true;
    const cancel = afterIdle(() => void serverAllows().then((yes) => {
      if (!yes || !here) return;
      listenForErrors();
      void startSending();
      setOn(true);
    }));
    return () => { here = false; cancel?.(); };
  }, [said]);

  useEffect(() => {
    if (said && pathname === "/" && !signedIn) countStep("Landing");
  }, [pathname, said, signedIn]);

  if (!insightsEnabled()) return null;
  return (
    <>
      {on && said && mayCount() && <Counters />}
      {choice === null && pathname === "/" && !signedIn && <InsightsAsk />}
    </>
  );
}
