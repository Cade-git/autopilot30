import { NextResponse } from "next/server";
import { resolveBuildId } from "@/lib/buildId";

const NO_STORE = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  Pragma: "no-cache",
} as const;

/** Public build id for the PWA update check. Never cached. */
export function versionResponse() {
  return NextResponse.json({ buildId: resolveBuildId() }, { headers: NO_STORE });
}
