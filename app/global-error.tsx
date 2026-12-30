"use client";

import { useEffect } from "react";
import { RecoveryScreen } from "@/components/layout/RecoveryScreen";
import { reportError } from "@/lib/insights/report";
import "./globals.css";

/** Root-layout crash screen. Must include html and body because it replaces the layout. */
export default function GlobalError({ error, retry, reset }: { error?: unknown; retry?: () => void; reset?: () => void }) {
  useEffect(() => reportError(error), [error]);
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
