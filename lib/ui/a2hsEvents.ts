import { demoSessionActive } from "@/lib/demoSession";
import { filmingSessionActive } from "@/lib/filming";
import { readNote, writeNote } from "./deviceStore";

/** Counts on this device only. Nothing is sent anywhere, and there is no name, time, address or browser in them. */
export const A2HS_EVENTS_KEY = "easylean:a2hs:events";
const EVENTS = ["a2hs_shown", "a2hs_steps_viewed", "a2hs_dismissed", "installed"] as const;
const PLATFORMS = ["ios-safari", "android-chrome", "in-app"] as const;
const MOST = 999;

export type A2hsEvent = (typeof EVENTS)[number];
export type A2hsPlatform = (typeof PLATFORMS)[number];
export interface A2hsDetail { platform: A2hsPlatform | null; entry?: "auto" | "manual"; step?: 1 | 2 | 3 }

const KNOWN = new RegExp(`^(?:${EVENTS.join("|")})\\|(?:${PLATFORMS.join("|")})(?:\\|(?:auto|manual))?(?:\\|[123])?$`);

/** Only ever called for somebody who has agreed to the Terms and is signed in. */
export function countA2hs(event: A2hsEvent, { platform, entry, step }: A2hsDetail): void {
  if (!platform || demoSessionActive() || filmingSessionActive()) return;
  if ((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true) return;
  let counts: Record<string, number> = {};
  try {
    const saved = JSON.parse(readNote("localStorage", A2HS_EVENTS_KEY) ?? "{}") as Record<string, unknown>;
    counts = Object.fromEntries(Object.entries(saved).filter((e): e is [string, number] => KNOWN.test(e[0]) && Number.isInteger(e[1])));
  } catch {
    // Unreadable counts start again.
  }
  const key = [event, platform, entry, step].filter(Boolean).join("|");
  writeNote("localStorage", A2HS_EVENTS_KEY, JSON.stringify({ ...counts, [key]: Math.min(MOST, (counts[key] ?? 0) + 1) }));
}
