import type { PlanInput } from "./planRequest";
import type { AppState, DailyPlan, Targets } from "./types";

/** Calls to our own server. */
export type Failure = "unpaid" | "limit" | "unhealthy" | "offline";

/** null when the server cannot be reached. */
export async function fetchPaid(): Promise<boolean | null> {
  try {
    const res = await fetch("/api/access", { cache: "no-store" });
    return res.ok ? ((await res.json()) as { paid: boolean }).paid : null;
  } catch {
    return null;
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

export async function fetchPlan(input: PlanInput): Promise<{ targets: Targets; plan: DailyPlan[] } | Failure> {
  try {
    const res = await fetch("/api/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (res.status === 402) return "unpaid";
    if (res.status === 403) return "limit";
    if (res.status === 422) return "unhealthy";
    return res.ok ? await res.json() : "offline";
  } catch {
    return "offline";
  }
}
