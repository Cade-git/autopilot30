import { addDays, daysBetween } from "../dates";
import { FROZEN_DAYS, shelfLife } from "../freshness";
import type { Aisle, Meal, StockItem, StockLine } from "../types";
import { CLOSE_ENOUGH, foodAmount, isStapleName, type FoodAmount } from "./storeFoods";

/**
 * What is probably in somebody's kitchen. Shopping fills it, eating empties it, and nobody ever has to look after it.
 * It is a good guess, not a count, so it only ever helps: it orders swaps, shortens the list and picks a reminder.
 */

export type Stock = Readonly<Record<string, StockItem>>;

export const STOCK_KEY_MAX = 80;
/** A used-up food is remembered this long, so a finished list doesn't ask for it again. */
const FORGET_EMPTY_DAYS = 14;
/** Dry and frozen food is forgotten after this, in case somebody stopped checking things off. */
const FORGET_DAYS = 180;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const AISLE_IDS: readonly Aisle[] = ["meat_deli", "dairy_eggs", "produce", "pantry_frozen"];
const isAmount = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1e6;
const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max;

const isDay = (v: unknown) => v === undefined || (typeof v === "string" && DATE.test(v));

export function isStockItem(v: unknown): v is StockItem {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
  const item = v as Record<string, unknown>;
  const last = item.last as Record<string, unknown> | undefined;
  return (
    isText(item.name, 200) && isAmount(item.qty) && isText(item.unit, 40) && AISLE_IDS.includes(item.aisle as Aisle) &&
    typeof item.boughtOn === "string" && DATE.test(item.boughtOn) &&
    isDay(item.frozenOn) &&
    (last === undefined || (typeof last === "object" && last !== null && isText(last.id, 120) && isAmount(last.qty) && isDay(last.boughtOn) && isDay(last.frozenOn))) &&
    (item.lists === undefined || isLists(item.lists))
  );
}

const isLine = (v: unknown): boolean => typeof v === "object" && v !== null && isAmount((v as Partial<StockLine>).covers) && isAmount((v as Partial<StockLine>).bought);

/** One entry for each week of the plan that the food was bought for. */
function isLists(v: unknown): boolean {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
  return Object.entries(v).every(([week, line]) => /^\d$/.test(week) && isLine(line) &&
    (line.cleared === undefined || line.cleared === true) && (line.kept === undefined || isLine(line.kept)));
}

/** The day a food is best used by, or null when it keeps or we don't know. */
export function bestBy(item: Pick<StockItem, "name" | "aisle" | "boughtOn" | "frozenOn">): string | null {
  if (item.frozenOn) return addDays(item.frozenOn, FROZEN_DAYS);
  const life = shelfLife(item.name, item.aisle);
  return life ? addDays(item.boughtOn, life.days) : null;
}

/** How much of a food to count on. Past its best-by day, none: the person decides about it, not us. */
export function onHand(stock: Stock, key: string, today: string): number {
  const item = stock[key];
  if (!item) return 0;
  const until = bestBy(item);
  return until !== null && until < today ? 0 : item.qty;
}

const round = (qty: number) => Math.round(qty * 100) / 100;

/**
 * Bought. What was still there joins the new food and keeps its older date, unless hardly anything was left. Food past
 * its best starts over, except the part that ticked weeks still count on (`counted`): their lists don't ask for it again.
 */
export function addStock(stock: Stock, bought: readonly FoodAmount[], today: string, id: string, counted = 0): Record<string, StockItem> {
  const next = { ...stock };
  for (const { key, name, aisle, qty, unit } of bought) {
    if (!(qty > 0) || isStapleName(name)) continue;
    const old = next[key]?.unit === unit ? next[key] : undefined;
    const left = old ? Math.max(onHand(stock, key, today), Math.min(old.qty, counted)) : 0;
    // Food past its best never makes what was bought today look old.
    const keepsDate = old && onHand(stock, key, today) > 0.15 * qty;
    next[key] = {
      name, aisle, unit, qty: round(left + qty), boughtOn: keepsDate ? old.boughtOn : today,
      ...(keepsDate && old.frozenOn ? { frozenOn: old.frozenOn } : {}),
      // Taking the purchase back brings the old food back as it was, with its own dates.
      last: { id, qty: old?.qty ?? 0, ...(old && !keepsDate ? { boughtOn: old.boughtOn, ...(old.frozenOn ? { frozenOn: old.frozenOn } : {}) } : {}) },
      ...(old?.lists ? { lists: old.lists } : {}),
    };
  }
  return next;
}

/** Writes down what a week's line stands for, or forgets it. */
export function setLine(stock: Stock, key: string, week: number, line: StockLine | null): Record<string, StockItem> {
  const item = stock[key];
  if (!item || (!line && !item.lists?.[week])) return { ...stock };
  const { lists, ...rest } = item;
  const { [week]: _old, ...others } = lists ?? {};
  const next = line ? { ...others, [week]: { ...line, covers: round(line.covers), bought: round(line.bought) } } : others;
  return { ...stock, [key]: { ...rest, ...(Object.keys(next).length ? { lists: next } : {}) } };
}

/** Not bought after all. */
export function takeBack(stock: Stock, bought: readonly FoodAmount[], id: string, others = 0): Record<string, StockItem> {
  const next = { ...stock };
  for (const { key, qty } of bought) {
    const item = next[key];
    if (!item) continue;
    const exact = item.last?.id === id ? item.last : undefined;
    const left = exact ? exact.qty : Math.max(0, item.qty - qty, Math.min(item.qty, others));
    const { last: _last, ...rest } = item;
    // Older food comes back with its own dates.
    if (exact?.boughtOn) {
      rest.boughtOn = exact.boughtOn;
      if (exact.frozenOn) rest.frozenOn = exact.frozenOn;
      else delete rest.frozenOn;
    }
    // A used-up food that another week's line stands for is kept, so that line isn't asked for again.
    if (left > 0 || item.lists) next[key] = { ...rest, qty: round(left) };
    else delete next[key];
  }
  return next;
}

/** What a meal needs at its portion, each food once. Salt, oil and spices are left out: those are always there. */
export function mealFoods(meal: Pick<Meal, "ingredients">, portion = 1): FoodAmount[] {
  const foods = new Map<string, FoodAmount>();
  for (const ingredient of meal.ingredients) {
    if (isStapleName(ingredient.name)) continue;
    const amount = foodAmount(ingredient);
    const same = foods.get(amount.key);
    foods.set(amount.key, { ...amount, qty: (same?.qty ?? 0) + amount.qty * portion });
  }
  return [...foods.values()];
}

/** A meal was eaten: its food is gone. */
export function takeFoods(stock: Stock, foods: readonly FoodAmount[], id: string): Record<string, StockItem> {
  const next = { ...stock };
  for (const { key, qty, unit } of foods) {
    const item = next[key];
    if (!item || item.unit !== unit) continue;
    next[key] = { ...item, qty: round(Math.max(0, item.qty - qty)), last: { id, qty: item.qty } };
  }
  return next;
}

/** It was not eaten after all. */
export function returnFoods(stock: Stock, foods: readonly FoodAmount[], id: string): Record<string, StockItem> {
  const next = { ...stock };
  for (const { key, qty, unit } of foods) {
    const item = next[key];
    if (!item || item.unit !== unit) continue;
    const { last, ...rest } = item;
    next[key] = { ...rest, qty: last?.id === id ? last.qty : round(item.qty + qty) };
  }
  return next;
}

export function freezeFood(stock: Stock, key: string, today: string): Record<string, StockItem> {
  const item = stock[key];
  return item ? { ...stock, [key]: { ...item, frozenOn: today } } : { ...stock };
}

/** Forgets what is long used up or too old to matter. Returns the same object when nothing goes. */
export function tidyStock(stock: Stock, today: string, needed: (key: string) => boolean = () => false): Stock {
  const keep = Object.entries(stock).filter(([key, item]) => {
    if (needed(key)) return true;
    const age = daysBetween(item.boughtOn, today);
    const until = bestBy(item);
    if (item.qty <= 0 && age > FORGET_EMPTY_DAYS) return false;
    return until !== null ? daysBetween(until, today) <= FORGET_EMPTY_DAYS : age <= FORGET_DAYS;
  });
  return keep.length === Object.keys(stock).length ? stock : Object.fromEntries(keep);
}

export const enough = (have: number, need: number) => have >= need * (1 - 2 * CLOSE_ENOUGH);

/** The foods a meal needs that aren't at home. `reserved` is what other planned meals will use first. */
export function missingFoods(meal: Pick<Meal, "ingredients">, portion: number, stock: Stock, today: string, reserved: ReadonlyMap<string, number> = new Map()): FoodAmount[] {
  return mealFoods(meal, portion).filter(({ key, qty, unit }) =>
    stock[key]?.unit !== unit || !enough(onHand(stock, key, today), (reserved.get(key) ?? 0) + qty));
}
