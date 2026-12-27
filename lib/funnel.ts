import { postJson } from "./api";
import { demoSessionActive } from "./demoSession";
import { filmingSessionActive } from "./filming";
import type { AppState } from "./types";

/** What the app reports for the beta funnel. The database turns "opened" and "logged" into day 1, 2 and 7 (012_funnel_events.sql). */
export const CLIENT_EVENTS = ["quiz_complete", "plan_viewed", "share_clicked", "opened", "logged"] as const;
export type ClientEvent = (typeof CLIENT_EVENTS)[number];

const KEY = "easylean:funnel";
/** These count once per device, the others once per account and day. */
const ONCE: readonly ClientEvent[] = ["quiz_complete", "plan_viewed"];

/**
 * Whether this event is new on this device, and notes it. Events are kept as "event|who|day", only for the current day
 * and the ones that count once.
 */
export function firstTime(storage: Pick<Storage, "getItem" | "setItem">, event: ClientEvent, who: string, day: string): boolean {
  const id = ONCE.includes(event) ? event : `${event}|${who}|${day}`;
  try {
    const saved: unknown = JSON.parse(storage.getItem(KEY) ?? "[]");
    const seen = Array.isArray(saved) ? saved.filter((x): x is string => typeof x === "string") : [];
    if (seen.includes(id)) return false;
    storage.setItem(KEY, JSON.stringify([...seen.filter((x) => !x.includes("|") || x.endsWith(`|${day}`)), id]));
    return true;
  } catch {
    return false; // without storage every page would count again
  }
}

/** Whether anything was ticked off or written down on that day. */
export function loggedAnything(s: Pick<AppState, "logs" | "plan">, day: string): boolean {
  const { date: _, ...log } = s.logs[day] ?? { date: day };
  return Object.values(log).some((v) => (Array.isArray(v) ? v.length > 0 : !!v)) || !!s.plan.find((d) => d.date === day)?.meals.some((m) => m.eaten);
}

/** Reports one step. Never in the demo or while filming, and never in anybody's way. */
export function track(event: ClientEvent, who = "", day = ""): void {
  if (typeof window === "undefined" || demoSessionActive() || filmingSessionActive()) return;
  if (!firstTime(window.localStorage, event, who, day)) return;
  void postJson("/api/events", { event, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
}
