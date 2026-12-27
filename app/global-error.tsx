"use client";

import { RecoveryScreen } from "@/components/layout/RecoveryScreen";
import "./globals.css";

/** Root-layout crash screen. Must include html and body because it replaces the layout. */
export default function GlobalError({ retry, reset }: { retry?: () => void; reset?: () => void }) {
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
