import { WEEK_COUNT } from "@/lib/groceries";

/**
 * Where the shopper was in the list, kept for this browser session only. iOS reloads an installed app whenever it
 * likes, and a list that jumps back to the top of Week 1 in the middle of a shop is a list that lost your place.
 */
export interface ListMemory {
  /** The day it was saved. Tomorrow the app picks the week again. */
  today: string;
  week: number;
  /** How far down the page each week was scrolled. */
  scroll: Record<string, number>;
  /** "Hide checked" was on. */
  hide?: true;
}

export const LIST_MEMORY_KEY = "easylean:grocery-list";

type Store = Pick<Storage, "getItem" | "setItem">;

const isWeek = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value < WEEK_COUNT;

/** Null when nothing usable was saved today. Private mode and a full disk both read as nothing saved. */
export function readListMemory(store: Store | null | undefined, today: string): ListMemory | null {
  try {
    const saved: unknown = JSON.parse(store?.getItem(LIST_MEMORY_KEY) ?? "null");
    if (!saved || typeof saved !== "object") return null;
    const { today: day, week, scroll, hide } = saved as Partial<ListMemory>;
    if (day !== today || !isWeek(week)) return null;
    const kept: Record<string, number> = {};
    if (scroll && typeof scroll === "object") {
      for (const [key, value] of Object.entries(scroll)) {
        if (isWeek(Number(key)) && typeof value === "number" && Number.isFinite(value) && value > 0) kept[key] = Math.round(value);
      }
    }
    return { today, week, scroll: kept, ...(hide === true && { hide }) };
  } catch {
    return null;
  }
}

export function saveListMemory(store: Store | null | undefined, memory: ListMemory): void {
  try {
    store?.setItem(LIST_MEMORY_KEY, JSON.stringify(memory));
  } catch {
    // Remembering the place is a nicety. The list works without it.
  }
}

/** A link that names a week wins, then the week they were last on today, then the app's own pick. */
export function weekToOpen(asked: number | null, memory: ListMemory | null, fallback: number): number {
  return asked ?? memory?.week ?? fallback;
}

/** How far down to put the page back. A week opened by a link starts at the top. */
export function scrollToRestore(asked: number | null, memory: ListMemory | null, week: number): number {
  if (asked !== null || !memory) return 0;
  return memory.scroll[String(week)] ?? 0;
}

export const rememberWeek = (memory: ListMemory | null, today: string, week: number): ListMemory => ({
  today,
  week,
  scroll: memory?.today === today ? memory.scroll : {},
  ...(memory?.today === today && memory.hide && { hide: memory.hide }),
});

export function rememberHide(memory: ListMemory | null, today: string, week: number, on: boolean): ListMemory {
  const { hide: _, ...rest } = rememberWeek(memory, today, week);
  return on ? { ...rest, hide: true } : rest;
}

export function rememberScroll(memory: ListMemory | null, today: string, week: number, y: number): ListMemory {
  const next = rememberWeek(memory, today, week);
  const scroll = { ...next.scroll };
  if (y > 0) scroll[String(week)] = Math.round(y);
  else delete scroll[String(week)];
  return { ...next, scroll };
}

const sessionStore = (): Storage | null => {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
};

export const readSessionListMemory = (today: string) => readListMemory(sessionStore(), today);
export const saveSessionListMemory = (memory: ListMemory) => saveListMemory(sessionStore(), memory);
