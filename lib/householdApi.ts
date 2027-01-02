import { todayKey } from "./dates";
import { postJson } from "./api";
import type { HouseholdView } from "./householdView";

/** Null: nothing to go by right now. "not_ready": the database doesn't know households yet. */
export async function fetchHousehold(user: string): Promise<HouseholdView | "not_ready" | null> {
  try {
    const res = await fetch(`/api/household?today=${todayKey()}`, { cache: "no-store" });
    if (res.status === 501) return "not_ready";
    if (!res.ok) return null;
    const { user: whose, ...view } = (await res.json()) as HouseholdView & { user: string };
    return whose === user ? view : null;
  } catch {
    return null;
  }
}

export const changeHousehold = (user: string, action: string, more: object = {}) => postJson("/api/household", { user, action, ...more });

const TOKEN_KEY = "easylean:join";
/** As long as a link works. */
const KEPT_FOR = 7 * 86_400_000;
/** The link's secret is after the #, so it never reaches a server log. It waits here while somebody signs in. */
export function keepInvite(token: string) {
  try { window.localStorage.setItem(TOKEN_KEY, JSON.stringify({ token, at: Date.now() })); } catch { /* Private mode: they open the link again. */ }
}
export function keptInvite(): string | null {
  try {
    const { token, at } = JSON.parse(window.localStorage.getItem(TOKEN_KEY) ?? "{}") as { token?: unknown; at?: unknown };
    if (typeof token === "string" && typeof at === "number" && Date.now() - at < KEPT_FOR) return token;
  } catch { /* Not one of ours, or storage is blocked. */ }
  dropInvite();
  return null;
}
export function dropInvite() {
  try { window.localStorage.removeItem(TOKEN_KEY); } catch { /* Nothing was kept. */ }
}

export const WHY_NOT: Record<string, string> = {
  invalid: "This link has been used, taken back, or is older than 7 days. Ask for a new one.",
  own: "This is your own invitation. Send it to somebody you cook for.",
  member: "You're already in a household. Leave that one first.",
  cook: "People have joined your household. Remove them first to join this one.",
  full: "That household is full.",
  taken: "This person has already joined.",
  slow_down: "That was a lot of tries. Wait a minute and try again.",
  adults_only: "Enter an age of 18 or older.",
  opt_in_required: "Check the box to go on.",
  consent_required: "Please agree to the updated Terms first.",
  not_ready: "Invitations aren't ready yet. Please try again soon.",
};
export const whyNot = (data: Record<string, unknown>) => WHY_NOT[String(data.error)] ?? "That didn't work. Check your connection and try again.";
