import { daysBetween } from "@/lib/dates";
import { isDemo, isFilming } from "@/lib/demo";
import type { AppState } from "@/lib/types";
import { insightsEnabled, optedOut } from "./flag";

/** The steps from first visit to habit. A step holds nothing but its name. No answers, food, weight or account. */
export const STEPS = [
  "Landing", "Quiz Start", "Quiz Step 1", "Quiz Step 2", "Quiz Step 3", "Quiz Step 4", "Quiz Step 5",
  "Sign Up", "First Plan", "Day 1 Meal Eaten", "Day 7 Return",
] as const;
export type Step = (typeof STEPS)[number];

const KEY = "easylean:steps";
type Saved = { sent: Step[]; waiting: Step[] };

const known = (v: unknown): Step[] => (Array.isArray(v) ? STEPS.filter((s) => v.includes(s)) : []);

function read(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Saved> | null;
    return { sent: known(v?.sent), waiting: known(v?.waiting) };
  } catch {
    return { sent: [], waiting: [] };
  }
}

function write(saved: Saved): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
    return true;
  } catch {
    return false; // Private window or full: better not counted than counted on every visit.
  }
}

let send: ((step: Step) => void) | null = null;

function flush() {
  if (!send) return;
  const saved = read();
  if (!saved.waiting.length || !write({ sent: [...saved.sent, ...saved.waiting], waiting: [] })) return;
  saved.waiting.forEach(send);
}

/** Counts a step once per browser. `leaving`: the page is about to be replaced, so the next page sends it. */
export function countStep(step: Step, { leaving = false } = {}): void {
  if (!insightsEnabled() || optedOut()) return;
  const saved = read();
  if (saved.sent.includes(step) || saved.waiting.includes(step)) return;
  if (write({ ...saved, waiting: [...saved.waiting, step] }) && !leaving) flush();
}

/** From here on steps are sent at once, starting with the ones that waited. */
export function startSending(how: (step: Step) => void): void {
  send = how;
  flush();
}

/** The two steps that only the plan can tell. Demo and filming sessions never count. */
export function stepsFrom(state: AppState, today: string): Step[] {
  if (!state.profile || isDemo(state) || isFilming(state) || (state.cycleNumber ?? 1) > 1) return [];
  const day = daysBetween(state.profile.startDate, today);
  if (day === 0) return state.plan.some((d) => d.date === today && d.meals.some((m) => m.eaten)) ? ["Day 1 Meal Eaten"] : [];
  // A week later, or any day of the week after it.
  return day >= 7 && day < 14 ? ["Day 7 Return"] : [];
}
