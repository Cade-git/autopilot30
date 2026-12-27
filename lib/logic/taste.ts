import { daysBetween, isDateKey } from "../dates";

/** A meal's running score and the day it was last changed. */
export interface TasteScore { s: number; on: string }

export type TasteTap = "eaten" | "uneaten" | "favorite" | "unfavorite" | "swapped_away" | "swap_undone";

const TAP: Record<TasteTap, number> = {
  eaten: 0.5, uneaten: -0.5,
  favorite: 1, unfavorite: -1,
  swapped_away: -1, swap_undone: 1,
};
/** Half of what a tap taught us is forgotten after this many days. */
export const TASTE_HALF_LIFE_DAYS = 30;
const MAX_SCORE = 3;
/** Never 0: only a dislike or an allergy removes a meal. */
export const MIN_WEIGHT = 0.25;
export const MAX_WEIGHT = 3;

const clamp = (x: number, lo: number, hi: number) => Math.min(Math.max(x, lo), hi);
const round = (x: number) => Math.round(x * 100) / 100;

export const isTasteScore = (v: unknown): v is TasteScore =>
  typeof v === "object" && v !== null && Object.keys(v).length === 2 && isDateKey((v as TasteScore).on) &&
  typeof (v as TasteScore).s === "number" && Math.abs((v as TasteScore).s) <= MAX_SCORE;

export function fadedScore(score: TasteScore | undefined, today: string): number {
  if (!score) return 0;
  return score.s * 0.5 ** (Math.max(0, daysBetween(score.on, today)) / TASTE_HALF_LIFE_DAYS);
}

export function recordTap(taste: Readonly<Record<string, TasteScore>>, mealId: string, tap: TasteTap, today: string): Record<string, TasteScore> {
  const s = round(clamp(fadedScore(taste[mealId], today) + TAP[tap], -MAX_SCORE, MAX_SCORE));
  const { [mealId]: _old, ...rest } = taste;
  return s === 0 ? rest : { ...rest, [mealId]: { s, on: today } };
}

/** How much more (above 1) or less (below 1) a meal should show up. */
export const weightOf = (score: number) => round(clamp(Math.exp(0.46 * score), MIN_WEIGHT, MAX_WEIGHT));

export function tasteWeights(taste: Readonly<Record<string, TasteScore>>, today: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, score] of Object.entries(taste)) {
    const weight = weightOf(fadedScore(score, today));
    if (weight !== 1) out[id] = weight;
  }
  return out;
}
