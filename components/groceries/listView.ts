import { WEEK_COUNT, isMoreKey, weekIndexFor } from "@/lib/groceries";
import type { GroceryItem } from "@/lib/types";

/** What the screen shows where the list goes. */
export type ListState = "list" | "all-checked" | "all-hidden" | "past" | "empty";

export function listState({ total, checked, hideChecked, week, currentDay }: {
  total: number;
  checked: number;
  hideChecked: boolean;
  week: number;
  currentDay: number;
}): ListState {
  // A week with nothing on it is either over or not written yet, and those are two different things to say.
  if (total === 0) return week < weekIndexFor(currentDay) ? "past" : "empty";
  if (checked === total) return hideChecked ? "all-hidden" : "all-checked";
  return "list";
}

/** The week a finished week's card sends you on to. Null once the 30 days are over. */
export function weekInProgress(currentDay: number): number | null {
  const week = weekIndexFor(Math.max(1, currentDay));
  return week < WEEK_COUNT ? week : null;
}

export const doneShoppingText = (count: number): string => `All set. ${count} ${count === 1 ? "item is" : "items are"} in your kitchen.`;

/**
 * Where "Done shopping" is offered. With everything ticked it is the main button of the card that says so. Before that
 * it waits at the end of the list. With nothing ticked there is nothing to finish.
 */
export function doneShoppingPlace(state: ListState, checked: number): "card" | "foot" | null {
  if (checked === 0) return null;
  return state === "all-checked" ? "card" : "foot";
}

/** The last food ticked, kept so one tap takes it back. */
export interface LastTick {
  week: number;
  key: string;
}

/**
 * Undo stays for as long as that food is still ticked on the week being shown: not for a few seconds, because a slip
 * is usually noticed a row or two later. Taking it back is the same as tapping the row again, so it is safe at any time.
 */
export function canUndoTick(last: LastTick | null, week: number, items: Pick<GroceryItem, "key" | "checked">[]): boolean {
  return !!last && last.week === week && !isMoreKey(last.key) && items.some((item) => item.key === last.key && item.checked);
}

/** "Hide checked" sits beside the count once there is something to hide. The all-hidden card has its own way back. */
export const showsHideChecked = (state: ListState, checked: number, hideChecked: boolean): boolean =>
  state !== "all-hidden" && state !== "past" && state !== "empty" && (checked > 0 || hideChecked);

/**
 * Where a note about a ticked row goes in its group: after the nearest row above it that is still to buy, which is
 * where the ticked row had been. Null puts it first. Undefined means the row is not in this group.
 */
export function noteAfter(row: string, group: Pick<GroceryItem, "key" | "checked">[]): string | null | undefined {
  const at = group.findIndex((item) => item.key === row);
  if (at < 0) return undefined;
  for (let i = at - 1; i >= 0; i--) if (!group[i].checked) return group[i].key;
  return null;
}
