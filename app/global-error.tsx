"use client";

import { useEffect } from "react";
import { RecoveryScreen } from "@/components/layout/RecoveryScreen";
import { reloadIfOutdated } from "@/lib/update";
import "./globals.css";

/** Root-layout crash screen. Must include html and body because it replaces the layout. */
export default function GlobalError({ retry, reset }: { retry?: () => void; reset?: () => void }) {
  // A copy of an older release may name files that are gone.
  useEffect(() => void reloadIfOutdated(), []);
  return (
    <html lang="en">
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
