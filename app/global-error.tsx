"use client";

import { DM_Sans, Fraunces } from "next/font/google";
import { useEffect } from "react";
import { RecoveryScreen } from "@/components/layout/RecoveryScreen";
import { reportError } from "@/lib/insights/count";
import { reloadIfOutdated } from "@/lib/update";
import "./globals.css";

// The same two typefaces, set up the same way, as app/layout.tsx. This screen replaces that layout, so it names them itself.
const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm", axes: ["opsz"] });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", axes: ["opsz"] });

/** Root-layout crash screen. Must include html and body because it replaces the layout. */
export default function GlobalError({ error, retry, reset }: { error?: unknown; retry?: () => void; reset?: () => void }) {
  useEffect(() => void reportError(error), [error]);
  // A copy of an older release may name files that are gone.
  useEffect(() => void reloadIfOutdated(), []);
  return (
    <html lang="en" className={`${dmSans.variable} ${fraunces.variable}`}>
      <body>
        <title>EasyLean</title>
        <RecoveryScreen
          title="EasyLean hit a snag"
          body="Your plan and logs are still saved on this device. Try again, or open Today."
          primaryLabel="Try again"
          onPrimary={() => (retry ?? reset)?.()}
        />
      </body>
    </html>
  );
}
