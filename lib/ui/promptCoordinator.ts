/**
 * One question at a time. The Home Screen card, the reminder card, the review question, the first-launch welcome and
 * the weekly "Your week is ready" share a single slot: one per session and one per day on the person's own calendar. It is claimed before anything is
 * drawn, and it stays taken after an answer. Whoever doesn't get it hasn't been shown, so it uses up no try.
 * "guide" is the Home Screen guide opened by hand: no card follows it that day, its own included.
 */
export type PromptKind = "install" | "reminders" | "review" | "welcome" | "week" | "guide";
/** Who would like to ask something now. */
export type PromptsDue = Partial<Record<Exclude<PromptKind, "welcome" | "guide">, boolean>>;

export const PROMPT_SLOT_KEY = "easylean:prompt-slot";
export const PROMPT_SESSION_KEY = "easylean:prompt-session";
/** The first day the Home Screen card could be offered on this device. */
export const INSTALL_DAY_KEY = "easylean:prompt-install-day";

interface Slot { kind: PromptKind; localDate: string; sessionId: string }

/** What storage would hold, for when it is blocked. */
const memory: Record<string, string> = {};
type Area = "localStorage" | "sessionStorage";

function read(area: Area, key: string): string | null {
  try {
    return window[area].getItem(key) ?? memory[key] ?? null;
  } catch {
    return memory[key] ?? null;
  }
}

function write(area: Area, key: string, value: string): void {
  try {
    window[area].setItem(key, value);
    delete memory[key];
  } catch {
    memory[key] = value;
  }
}

function session(): string {
  const known = read("sessionStorage", PROMPT_SESSION_KEY);
  if (known) return known;
  const id = Math.random().toString(36).slice(2, 12);
  write("sessionStorage", PROMPT_SESSION_KEY, id);
  return id;
}

function slot(): Slot | null {
  try {
    const saved = JSON.parse(read("localStorage", PROMPT_SLOT_KEY) ?? "null") as Slot | null;
    return saved && typeof saved.kind === "string" && typeof saved.localDate === "string" ? saved : null;
  } catch {
    return null;
  }
}

/**
 * Whose turn it is among those that are due. The Home Screen card goes first on the first day it can be offered. After
 * that a due review goes first, and the reminders and the Home Screen card take turns. The week comes last: it is back
 * in seven days.
 */
export function promptTurn(due: PromptsDue, installDay: string | null, today: string, last: PromptKind | null): PromptKind | null {
  if (due.install && (!installDay || installDay === today)) return "install";
  if (due.review) return "review";
  if (due.reminders && !(due.install && last === "reminders")) return "reminders";
  return due.install ? "install" : due.week ? "week" : null;
}

/** True when this one may be shown now, and then the slot is taken. Asking again for the same one stays true all session. */
export function claimPrompt(kind: PromptKind, today: string, due: PromptsDue = {}): boolean {
  const taken = slot();
  const id = session();
  if (taken?.sessionId === id) return taken.kind === kind;
  if (due.install && !read("localStorage", INSTALL_DAY_KEY)) write("localStorage", INSTALL_DAY_KEY, today);
  if (taken?.localDate === today) return false;
  const turn = promptTurn(due, read("localStorage", INSTALL_DAY_KEY), today, taken?.kind ?? null);
  if (turn && turn !== kind) return false;
  takePromptSlot(kind, today);
  return true;
}

/** For something the person opened themself: it always opens, and nothing else asks for the rest of the day. */
export function takePromptSlot(kind: PromptKind, today: string): void {
  write("localStorage", PROMPT_SLOT_KEY, JSON.stringify({ kind, localDate: today, sessionId: session() } satisfies Slot));
}
