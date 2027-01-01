import { takeEarly } from "./ui/early";
import type { TastePrefs } from "./logic/taste";
import { libraryVersion } from "./data/library";
import type { CustomRecipe } from "./logic/customRecipes";
import { recipesForPlan, type RecipePlan, type RecipePlanMode } from "./logic/recipePlan";
import type { PlanInput } from "./planRequest";
import type { Sent } from "./recipeOutbox";
import type { Entries } from "./sync";
import type { AppState, DailyPlan, Targets } from "./types";

/** Calls to our own server. */
export type Failure = "unpaid" | "limit" | "unhealthy" | "needs_likes" | "invalid" | "offline";

function goAgree() {
  if (typeof window === "undefined") return;
  const path = window.location.pathname;
  if (path === "/agree" || path.startsWith("/demo") || path === "/film") return;
  window.location.assign(`/agree?next=${encodeURIComponent(path)}`);
}

async function consentRequired(res: Response): Promise<boolean> {
  if (res.status !== 403) return false;
  const data = (await res.clone().json().catch(() => null)) as { error?: string } | null;
  if (data?.error !== "consent_required") return false;
  goAgree();
  return true;
}

export interface AccessAnswer {
  paid: boolean;
  user: string | null;
  email?: string | null;
  consented?: boolean;
  currentConsent?: boolean;
  /** Agreed to recipe import as it works now. */
  importConsent?: boolean;
  /** The account whose data is on this device no longer exists. */
  deleted?: boolean;
}
/**
 * Who is signed in (null: nobody) and whether they subscribe. null when the server cannot be reached.
 * `device` is the account whose data this device holds.
 */
export async function fetchAccess(device?: string | null): Promise<AccessAnswer | null> {
  try {
    const from = performance.now();
    const early = await takeEarly("access", device);
    // That one took long and failed: the server can't be reached now. Asking again would only double the wait.
    if (!early && performance.now() - from > 3000) return null;
    const res = early ?? await fetch("/api/access", { cache: "no-store", ...(device ? { headers: { "X-Device-User": device } } : {}) });
    const answer = res.ok ? ((await res.json()) as AccessAnswer | null) : null;
    return typeof answer?.paid === "boolean" ? answer : null;
  } catch {
    return null;
  }
}

export interface SyncAnswer {
  rev: number;
  entries: Entries;
  /** Not saved: the database doesn't know these yet. */
  held?: string[];
}
export interface SyncLater {
  later: true;
  status: number;
  retryAfter: string | null;
}
/** Sends this device's changes and gets everyone else's. "stop" when trying again would not help. */
export async function postSync(
  user: string,
  since: number,
  changes: Entries,
  opts?: { keepalive?: boolean },
): Promise<SyncAnswer | "stop" | SyncLater | "consent" | { badKey: string }> {
  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user, since, changes, v: 2 }),
      keepalive: !!opts?.keepalive,
    });
    if (await consentRequired(res)) return "consent";
    if (res.ok) return (await res.json()) as SyncAnswer;
    if (res.status === 400) {
      const data = (await res.json().catch(() => null)) as { error?: string; key?: string } | null;
      if (data?.error === "bad_entry" && typeof data.key === "string" && data.key) return { badKey: data.key };
    }
    if (res.status === 429 || res.status >= 500) {
      return { later: true, status: res.status, retryAfter: res.headers.get("Retry-After") };
    }
    return "stop";
  } catch {
    return { later: true, status: 0, retryAfter: null };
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
  recipePlan: RecipePlan = { mode: "off" },
  taste: TastePrefs = {},
): Promise<{ targets: Targets; plan: DailyPlan[] } | Failure> {
  // Only the recipes that can be used, without their steps, which can be long.
  const usable = recipePlan.mode === "off" ? [] : recipesForPlan(customRecipes, input.dietPreference, foodDislikes).map((recipe) => ({ ...recipe, steps: [] }));
  try {
    const res = await fetch("/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...input, favoriteMealIds, foodDislikes, foodLikes, customRecipes: usable, recipePlan, ...taste, library: libraryVersion() }),
    });
    if (await consentRequired(res)) return "offline";
    if (res.status === 402) return "unpaid";
    if (res.status === 403) return "limit";
    if (res.status === 422) return ((await res.json().catch(() => null)) as { error?: string } | null)?.error === "needs_likes" ? "needs_likes" : "unhealthy";
    if (res.status === 400) return "invalid";
    const made = res.ok ? ((await res.json()) as { targets?: Targets; plan?: DailyPlan[] } | null) : null;
    return made?.targets && Array.isArray(made.plan) ? { targets: made.targets, plan: made.plan } : "offline";
  } catch {
    return "offline";
  }
}

export async function fetchCustomRecipes(): Promise<{ recipes: CustomRecipe[]; planMode?: RecipePlanMode | null } | null> {
  try {
    const res = await fetch("/api/recipes", { cache: "no-store" });
    if (await consentRequired(res)) return null;
    if (!res.ok) return null;
    const json = (await res.json()) as { recipes?: CustomRecipe[]; planMode?: RecipePlanMode | null };
    return { recipes: json.recipes ?? [], planMode: json.planMode };
  } catch {
    return null;
  }
}

export async function saveRecipePlanMode(mode: RecipePlanMode): Promise<boolean> {
  return (await postJson("/api/recipes/plan-mode", { mode })).status === 200;
}

/** A recipe the account refuses for what it is will be refused again, so it is not worth sending twice. */
const refusedForGood = (status: number) => status === 400 || status === 413 || status === 422;

export async function saveCustomRecipeRemote(recipe: CustomRecipe): Promise<Sent> {
  const { status } = await postJson("/api/recipes", recipe);
  return status === 200 ? "ok" : refusedForGood(status) ? "rejected" : "retry";
}

export async function deleteCustomRecipeRemote(id: string): Promise<Sent> {
  try {
    const res = await fetch("/api/recipes", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    return res.ok || res.status === 404 ? "ok" : refusedForGood(res.status) ? "rejected" : "retry";
  } catch {
    return "retry";
  }
}
