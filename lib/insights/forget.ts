export const INSIGHTS_KEY = "easylean:insights";
export const STEPS_KEY = "easylean:steps";
export const CHOICE_EVENT = "easylean:insights-choice";

/**
 * What a visitor said about being counted, and their steps, on a phone that still holds the plan of an account whose
 * sign-in ended. When that account's things are cleared away, these stay: they aren't that account's.
 */
export function visitorsKeys(box: Pick<Storage, "getItem">): string[] {
  try {
    const choice = JSON.parse(box.getItem(INSIGHTS_KEY) ?? "null") as { guest?: unknown; user?: unknown } | null;
    return choice?.guest === true && !choice.user ? [INSIGHTS_KEY, STEPS_KEY] : [];
  } catch {
    return [];
  }
}

/** At sign-out: the next person on this phone is somebody else, and is asked for themself. */
export function forgetInsights(): void {
  try {
    localStorage.removeItem(INSIGHTS_KEY);
    localStorage.removeItem(STEPS_KEY);
    window.dispatchEvent(new Event(CHOICE_EVENT));
  } catch {
    // Storage is blocked, so there is nothing of ours in it.
  }
}
