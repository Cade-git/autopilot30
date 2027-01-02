"use client";

import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { usePathname } from "next/navigation";
import { mayCount } from "@/lib/insights/choice";
import { cleanPath, cleanUrl } from "@/lib/insights/clean";

/** Everything Vercel's script is about to send, down to the page's name. Nothing at all after a no, or in the demo. */
export function cleanEvent<T extends { url: string; route?: string | null }>(event: T): T | null {
  if (!mayCount()) return null;
  return { ...event, url: cleanUrl(event.url), ...("route" in event ? { route: event.route ? cleanPath(event.route) : event.route } : {}), ...("path" in event ? { path: cleanPath(String(event.path)) } : {}) };
}

/**
 * Vercel's own Next.js version reads the address itself and passes it along next to the one we clean, so an unknown
 * page kept its real name. This gives it the clean name instead.
 */
export default function Counters() {
  const page = cleanPath(usePathname());
  return (
    <>
      <Analytics mode="production" framework="next" route={page} path={page} beforeSend={cleanEvent}
        basePath={process.env.NEXT_PUBLIC_VERCEL_OBSERVABILITY_BASEPATH} configString={process.env.NEXT_PUBLIC_VERCEL_OBSERVABILITY_CLIENT_CONFIG} />
      <SpeedInsights framework="next" route={page} beforeSend={cleanEvent}
        basePath={process.env.NEXT_PUBLIC_VERCEL_OBSERVABILITY_BASEPATH} configString={process.env.NEXT_PUBLIC_VERCEL_OBSERVABILITY_CLIENT_CONFIG} />
    </>
  );
}
