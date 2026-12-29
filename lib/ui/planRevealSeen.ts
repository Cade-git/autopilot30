const PREFIX = "easylean:plan-reveal-seen:";

export function planRevealSeenKey(owner: string, planKey: string): string {
  return `${PREFIX}${owner || "anon"}:${planKey || "plan"}`;
}

export function hasSeenPlanReveal(owner: string, planKey: string): boolean {
  try {
    return localStorage.getItem(planRevealSeenKey(owner, planKey)) === "1";
  } catch {
    return false;
  }
}

export function markPlanRevealSeen(owner: string, planKey: string): void {
  try {
    localStorage.setItem(planRevealSeenKey(owner, planKey), "1");
  } catch {
    // Private mode can block storage. The in-memory session flag still covers this visit.
  }
}
