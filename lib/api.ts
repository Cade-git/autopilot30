import type { CustomRecipe } from "./logic/customRecipes";
import type { PlanInput } from "./planRequest";
import type { Edits, Entries } from "./sync";
import type { AppState, DailyPlan, Targets } from "./types";

/** Calls to our own server. */
export type Failure = "unpaid" | "limit" | "unhealthy" | "offline";

/** Who is signed in (null: nobody) and whether they subscribe. null when the server cannot be reached. */
export async function fetchAccess(): Promise<{ paid: boolean; user: string | null; email?: string | null } | null> {
  try {
    const res = await fetch("/api/access", { cache: "no-store" });
    return res.ok ? ((await res.json()) as { paid: boolean; user: string | null; email?: string | null }) : null;
  } catch {
    return null;
  }
}

export interface SyncAnswer {
  rev: number;
  entries: Entries;
  clock?: number; // the server's time in milliseconds
}
/** Sends this device's changes and gets everyone else's. "stop" when trying again would not help. */
export async function postSync(user: string, since: number, changes: Entries, times: Edits): Promise<SyncAnswer | "stop" | "later"> {
  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user, since, changes, times }),
    });
    if (res.ok) return (await res.json()) as SyncAnswer;
    return res.status === 429 || res.status >= 500 ? "later" : "stop";
  } catch {
    return "later";
  }
}

/** Runs one of the small account requests. The status is 0 when there is no connection. */
export async function postJson(path: string, body: object = {}): Promise<{ status: number; data: Record<string, unknown> }> {
  try {
    const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { status: res.status, data: ((await res.json().catch(() => null)) ?? {}) as Record<string, unknown> };
  } catch {
    return { status: 0, data: {} };
  }
}

export async function fetchDemo(today: string, day: 7 | 16): Promise<AppState | null> {
  try {
    const res = await fetch(`/api/demo?today=${today}&day=${day}`, { cache: "no-store" });
    return res.ok ? ((await res.json()) as AppState) : null;
  } catch {
    return null;
  }
}

export async function fetchPlan(
  input: PlanInput,
  favoriteMealIds: string[] = [],
  foodDislikes: string[] = [],
  foodLikes: string[] = [],
  customRecipes: CustomRecipe[] = [],
): Promise<{ targets: Targets; plan: DailyPlan[] } | Failure> {
  try {
    const res = await fetch("/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...input, favoriteMealIds, foodDislikes, foodLikes, customRecipes }),
    });
    if (res.status === 402) return "unpaid";
    if (res.status === 403) return "limit";
    if (res.status === 422) return "unhealthy";
    return res.ok ? await res.json() : "offline";
  } catch {
    return "offline";
  }
}
