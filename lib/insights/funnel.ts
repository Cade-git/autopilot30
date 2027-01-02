import { daysBetween } from "@/lib/dates";
import { isDemo, isFilming } from "@/lib/demo";
import type { AppState } from "@/lib/types";
import { heardNo, mayCount, readChoice, tell, tiedTo } from "./choice";
import { STEPS_KEY } from "./forget";

/** The steps from first visit to habit. A step holds nothing but its name. No answers, food, weight or account. */
export const STEPS = [
  "Landing", "Quiz Start", "Quiz Step 1", "Quiz Step 2", "Quiz Step 3", "Quiz Step 4", "Quiz Step 5",
  "Sign Up", "First Plan", "Day 1 Active", "Day 7 Return",
] as const;
export type Step = (typeof STEPS)[number];

type Saved = { sent: Step[]; waiting: Step[] };

const known = (v: unknown): Step[] => (Array.isArray(v) ? STEPS.filter((s) => v.includes(s)) : []);

function read(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(STEPS_KEY) ?? "{}") as Partial<Saved> | null;
    return { sent: known(v?.sent), waiting: known(v?.waiting) };
  } catch {
    return { sent: [], waiting: [] };
  }
}

function write(saved: Saved): boolean {
  try {
    localStorage.setItem(STEPS_KEY, JSON.stringify(saved));
    return true;
  } catch {
    return false; // Private window or full: better not counted than counted on every visit.
  }
}

let started = false;
let sending = false;

/** A step leaves the waiting list only once the server has it. Sent twice, it is stored once. */
async function flush(): Promise<void> {
  if (!started || sending || !mayCount()) return;
  const { waiting } = read();
  if (!waiting.length) return;
  sending = true;
  const on = await tell({ action: "steps", visitor: readChoice()!.visitor, steps: waiting });
  sending = false;
  if (on === null) return; // Not reached: the next step or page tries again.
  if (!on) return heardNo();
  if (!mayCount()) return;
  const now = read();
  if (write({ sent: [...now.sent, ...waiting], waiting: now.waiting.filter((s) => !waiting.includes(s)) })) await flush();
}

/** Counts a step once per browser, for people who allowed it. `leaving`: the page is about to be replaced, so the next page sends it. */
export function countStep(step: Step, { leaving = false } = {}): void {
  if (!mayCount()) return;
  const saved = read();
  if (saved.sent.includes(step) || saved.waiting.includes(step)) return;
  if (write({ ...saved, waiting: [...saved.waiting, step] }) && !leaving) void flush();
}

/** From here on steps are sent at once, starting with the ones that waited. */
export function startSending(): Promise<void> {
  started = true;
  return flush();
}

/** After signing in: what this device sent before now belongs to the account, and goes when the account goes. */
export async function tieToAccount(user: string): Promise<void> {
  const choice = readChoice();
  if (!mayCount() || !choice || choice.user === user) return;
  const on = await tell({ action: "steps", visitor: choice.visitor, steps: [] });
  if (on) tiedTo(user);
  else if (on === false) heardNo();
}

/** The two steps that only the plan can tell. Demo and filming sessions never count. */
export function stepsFrom(state: AppState, today: string): Step[] {
  if (!state.profile || isDemo(state) || isFilming(state) || (state.cycleNumber ?? 1) > 1) return [];
  const day = daysBetween(state.profile.startDate, today);
  if (day === 0) return state.plan.some((d) => d.date === today && d.meals.some((m) => m.eaten)) ? ["Day 1 Active"] : [];
  // A week later, or any day of the week after it.
  return day >= 7 && day < 14 ? ["Day 7 Return"] : [];
}
