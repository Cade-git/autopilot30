import { isBatchable, markBatches } from "./batch";
import { goalOf } from "./calc";
import { PLAN_DAYS } from "./config";
import { MEALS } from "./data/library";
import { STAPLES } from "./data/staples";
import { addDays } from "./dates";
import { isMainSlot } from "./eatingStyle";
import { cookWithin, LEFTOVER_DAYS, shelfLife } from "./freshness";
import { isCustomRecipeId } from "./logic/customRecipes";
import { filterMealsForSlot, mealLikeScore } from "./logic/foodPrefs";
import { tasteScorer, type TastePrefs } from "./logic/taste";
import { fitsSlot, isTreat, mealsForSlot, proteinOf, proteinShares, treatsPerWeek, TREATS_PER_WEEK, type PoolProfile } from "./mealPool";
import type { DailyPlan, Meal, MealProtein, MealSlot, PlannedMeal, UserProfile } from "./types";

/**
 * Makes the 30 days, one week at a time, the way somebody who shops once a week would:
 * 1. share the week's lunches and dinners out over beef, chicken and seafood, as the eating style asks,
 * 2. pick the meals: favorites and likes first, nothing from last week if it can be helped, few half-used ingredients,
 * 3. lay them out: three dinners a week are cooked for two and come back as the next day's lunch. Fish, ground meat and
 *    chicken go early, and food that keeps goes later.
 * Nothing here is random. The same answers and start date always give the same plan, on the phone and on the server.
 */
export interface PlanPrefs extends TastePrefs {
  /** Whole weeks at the start that stay as they are. The weeks after them are planned to follow on. */
  kept?: readonly DailyPlan[];
  favoriteMealIds?: readonly string[];
  foodDislikes?: readonly string[];
  foodLikes?: readonly string[];
}

export type PlannerProfile = PoolProfile & Pick<UserProfile, "mealsPerDay" | "startDate"> & Partial<Pick<UserProfile, "startWeightKg" | "goalWeightKg">>;

const isGaining = ({ startWeightKg, goalWeightKg }: PlannerProfile) => !!startWeightKg && !!goalWeightKg && goalOf({ startWeightKg, goalWeightKg }) === "gain";

/** Nothing shows up more often than this in a week, unless their dislikes leave too little to choose from. */
export const MAX_PER_WEEK = 2;

/** A hearted breakfast or snack can come once more. */
export const MAX_LOVED = 3;

/** Dinners a week that are cooked once and eaten twice: tonight, and as tomorrow's lunch. */
export const PAIRS_PER_WEEK = 3;

const slotsOf = (mealsPerDay: 2 | 3): MealSlot[] => (mealsPerDay === 3 ? ["breakfast", "lunch", "dinner", "snack"] : ["lunch", "dinner", "snack"]);

/** A steady number from 0 to 1 for a piece of text, so two cycles don't start with the same meals. */
function shuffle(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 2246822507);
  hash ^= hash >>> 13;
  return (hash >>> 0) / 4294967296;
}

interface Choice {
  meal: Meal;
  times: number;
}

class Month {
  private readonly lastWeek = new Map<string, number>();
  private readonly uses = new Map<string, number>();
  private readonly favorites: ReadonlySet<string>;
  private treatsLeft = 0;
  private fresh = new Set<string>();
  private kinds = new Map<string, number>();
  week = 0;

  /** How much protein counts when choosing. Plates without meat need it more. */
  private readonly proteinPull: number;

  /** Grams per 100 calories past which more protein doesn't count. */
  private readonly enoughProtein: number;

  constructor(favorites: readonly string[], private readonly likes: readonly string[], private readonly treats: number, private readonly seed: string, vegetarian: boolean, gaining: boolean, private readonly taste: (meal: Meal) => number) {
    this.enoughProtein = gaining ? 6 : 12;
    this.proteinPull = vegetarian ? 1.5 : 0.35;
    this.favorites = new Set(favorites);
  }

  startWeek(week: number, days: number) {
    this.week = week;
    this.treatsLeft = Math.round((this.treats * days) / 7);
    this.fresh = new Set();
    this.kinds = new Map();
  }

  /** Remembers a week that was planned before. */
  keep(week: number, meals: readonly string[]) {
    for (const id of meals) {
      this.lastWeek.set(id, week);
      this.uses.set(id, (this.uses.get(id) ?? 0) + 1);
    }
  }

  /** Somebody who gains weight eats big plates, and those of the leanest dishes hold far more protein than anyone needs. */
  private proteinPoints(per100: number): number {
    return this.enoughProtein < 12 ? this.enoughProtein - 2 * Math.max(0, per100 - this.enoughProtein) : Math.min(this.enoughProtein, per100);
  }

  private score(meal: Meal): number {
    const favorite = this.favorites.has(meal.id);
    const since = this.lastWeek.has(meal.id) ? this.week - this.lastWeek.get(meal.id)! : Infinity;
    const again = since === 1 ? 7 : since === 2 ? 3.5 : since === 3 ? 1.5 : 0;
    const perishable = meal.ingredients.filter((i) => shelfLife(i.name, i.aisle));
    const shared = perishable.filter((i) => this.fresh.has(i.name)).length;
    return (
      (favorite ? 8 : 0) +
      this.taste(meal) +
      (isCustomRecipeId(meal.id) ? 3 : 0) +
      Math.min(6, 2.5 * mealLikeScore(meal, this.likes)) +
      // There is room for comfort food at maintenance, so it comes up on its own. Elsewhere it has to earn its place.
      (isTreat(meal) && this.treats >= TREATS_PER_WEEK.maintain ? 1.5 : 0) +
      this.proteinPull * this.proteinPoints((meal.proteinG / meal.calories) * 100) +
      Math.min(1.5, 0.5 * shared) -
      again -
      0.6 * (this.uses.get(meal.id) ?? 0) -
      1.2 * (this.kinds.get(meal.emoji ?? meal.id) ?? 0) +
      2 * shuffle(`${this.seed}:${this.week}:${meal.id}`)
    );
  }

  /** The best meals for `servings` plates, using at most `distinct` of them. */
  choose(pool: readonly Meal[], servings: number, distinct: number, loved = MAX_PER_WEEK): Choice[] {
    const chosen: Choice[] = [];
    let left = [...pool];
    const take = () => {
      const plain = left.filter((meal) => !isTreat(meal) || this.treatsLeft > 0 || this.favorites.has(meal.id));
      const best = (plain.length ? plain : left)
        .map((meal) => ({ meal, score: this.score(meal) }))
        .sort((a, b) => b.score - a.score || a.meal.id.localeCompare(b.meal.id))[0].meal;
      left = left.filter((meal) => meal.id !== best.id);
      chosen.push({ meal: best, times: 1 });
      if (isTreat(best)) this.treatsLeft -= 1;
      for (const i of best.ingredients) if (shelfLife(i.name, i.aisle)) this.fresh.add(i.name);
      const kind = best.emoji ?? best.id;
      this.kinds.set(kind, (this.kinds.get(kind) ?? 0) + 1);
    };
    for (let i = 0; i < Math.min(distinct, pool.length); i++) take();
    // Cook once, eat twice: what reheats well comes back first, then what has to be cooked soonest, and never a treat if
    // something else can.
    const order = (meal: Meal) => (isTreat(meal) ? 2 : isBatchable(meal) ? 0 : 1);
    const twice = [...chosen].sort((a, b) => order(a.meal) - order(b.meal) || cookWithin(a.meal) - cookWithin(b.meal));
    const first = loved > MAX_PER_WEEK ? chosen.find(({ meal }) => this.favorites.has(meal.id) && !isTreat(meal)) : undefined;
    const again = first ? [first, first, ...twice.filter((choice) => choice !== first)] : twice;
    for (let extra = servings - chosen.length, i = 0; extra > 0 && again.length; extra--, i++) {
      const next = again[i % again.length];
      // A treat twice is two treats. When the week has no room for that, something new is cooked instead.
      if (isTreat(next.meal) && !this.favorites.has(next.meal.id)) {
        if (this.treatsLeft <= 0 && left.some((meal) => !isTreat(meal))) {
          take();
          continue;
        }
        this.treatsLeft -= 1;
      }
      next.times += 1;
    }
    for (const { meal, times } of chosen) {
      this.lastWeek.set(meal.id, this.week);
      this.uses.set(meal.id, (this.uses.get(meal.id) ?? 0) + times);
    }
    return chosen;
  }
}

interface Place {
  day: number;
  slot: MealSlot;
}

/**
 * The dinners that are cooked for two, with the lunch after each. Spread over the week, and what spoils first is cooked
 * first. Fish is better fresh, so it is only used when little else is planned twice.
 */
function pairUp(choices: Choice[], length: number, wanted: number): Map<Place, Meal> {
  const fish = (meal: Meal) => Number(proteinOf(meal) === "seafood");
  const pairs = choices
    .filter(({ meal, times }) => times === 2 && isBatchable(meal))
    .map(({ meal }) => meal)
    .sort((a, b) => fish(a) - fish(b) || cookWithin(a) - cookWithin(b) || a.id.localeCompare(b.id))
    .slice(0, wanted)
    .sort((a, b) => cookWithin(a) - cookWithin(b) || a.id.localeCompare(b.id));
  const out = new Map<Place, Meal>();
  pairs.forEach((meal, i) => {
    const day = Math.floor((i * (length - 1)) / pairs.length);
    out.set({ day, slot: "dinner" }, meal).set({ day: day + 1, slot: "lunch" }, meal);
  });
  return out;
}

/** Puts a week's meals on its days. `fixed` places are already decided. `eaten[day]` holds what is already on a day; day -1 is the last one of the week before. */
function layOut(choices: Choice[], places: Place[], eaten: Map<number, Set<string>>, fixed: ReadonlyMap<Place, Meal> = new Map()): Map<Place, Meal> {
  const order = [...choices].sort((a, b) => cookWithin(a.meal) - cookWithin(b.meal) || a.meal.id.localeCompare(b.meal.id));
  const rank = new Map(order.map((choice, i) => [choice.meal.id, i]));
  const left = new Map(order.map(({ meal, times }) => [meal.id, times]));
  const byId = new Map(order.map(({ meal }) => [meal.id, meal]));
  const cooked = new Map<string, number>();
  const out = new Map<Place, Meal>(fixed);
  for (const [{ day }, { id }] of fixed) {
    left.set(id, left.get(id)! - 1);
    cooked.set(id, Math.max(day, cooked.get(id) ?? day));
  }
  const on = (day: number, id: string) => [...out].some(([place, meal]) => place.day === day && meal.id === id) || !!eaten.get(day)?.has(id);
  const kindOn = (day: number, kind: MealProtein, slot?: MealSlot) => [...out].some(([place, meal]) => place.day === day && (!slot || place.slot === slot) && proteinOf(meal) === kind);

  for (const place of places) {
    const cost = (id: string) => {
      const meal = byId.get(id)!;
      const last = cooked.get(id);
      const kind = proteinOf(meal);
      let sum = 0;
      if (on(place.day, id)) sum += 1000;
      if (on(place.day - 1, id)) sum += 200;
      if (last === undefined) sum += 1.1 * rank.get(id)! - (left.get(id)! > 1 ? 2.5 : 0);
      else sum += place.day - last <= LEFTOVER_DAYS ? -4 : 8;
      if (isMainSlot(place.slot)) {
        if (kindOn(place.day, kind)) sum += 2.5;
        if (kindOn(place.day - 1, kind, place.slot)) sum += 1;
        if (meal.slot !== place.slot) sum += 0.6;
      }
      return sum;
    };
    const best = [...left.keys()].filter((id) => left.get(id)! > 0).sort((a, b) => cost(a) - cost(b) || a.localeCompare(b))[0];
    out.set(place, byId.get(best)!);
    cooked.set(best, place.day);
    left.set(best, left.get(best)! - 1);
  }

  // The last days get whatever is left, which can put a meal next to itself. Trade places until nothing can be better.
  const clash = (place: Place) => {
    const { id } = out.get(place)!;
    const others = [...out].filter(([p, meal]) => p !== place && meal.id === id);
    return others.reduce((sum, [p]) => sum + (p.day === place.day ? 10 : Math.abs(p.day - place.day) === 1 ? 3 : 0), 0) +
      (eaten.get(place.day)?.has(id) ? 10 : 0) + (eaten.get(place.day - 1)?.has(id) ? 3 : 0);
  };
  const total = () => places.reduce((sum, place) => sum + clash(place), 0);
  for (let pass = 0; pass < 4; pass++) {
    const before = total();
    if (!before) break;
    for (const a of places) {
      if (!clash(a)) continue;
      let least = total();
      let trade: Place | null = null;
      for (const b of places) {
        if (a === b || !fitsSlot(out.get(b)!, a.slot) && fitsSlot(out.get(a)!, a.slot)) continue;
        const [x, y] = [out.get(a)!, out.get(b)!];
        out.set(a, y).set(b, x);
        const now = total();
        out.set(a, x).set(b, y);
        if (now < least) [least, trade] = [now, b];
      }
      if (trade) {
        const [x, y] = [out.get(a)!, out.get(trade)!];
        out.set(a, y).set(trade, x);
      }
    }
    if (total() >= before) break;
  }
  return out;
}

/** 30 days of meals, or none when the dislikes leave nothing to plan with. A disliked food is never used. */
export function generatePlan(
  profile: PlannerProfile,
  allMeals: readonly Meal[] = MEALS,
  favoriteMealIds: readonly string[] = [],
  prefs: PlanPrefs = {},
): DailyPlan[] {
  const dislikes = prefs.foodDislikes ?? [];
  const slots = slotsOf(profile.mealsPerDay);
  const meals = [...allMeals].sort((a, b) => a.id.localeCompare(b.id));
  /** Their style first, then anything they don't dislike, then a plain staple. */
  const poolFor = (slot: MealSlot): Meal[] => {
    const pool = mealsForSlot(slot, profile, dislikes, meals);
    if (pool.length) return pool;
    const allowed = profile.dietPreference === "vegetarian" ? meals.filter((m) => m.tags.includes("vegetarian")) : meals;
    return filterMealsForSlot([...allowed], (m) => fitsSlot(m, slot), dislikes, slot, STAPLES);
  };
  const pools = new Map(slots.map((slot) => [slot, poolFor(slot)]));
  // Everything is disliked. The caller asks for more likes instead (NEEDS_LIKES in Toast).
  if ([...pools.values()].some((pool) => !pool.length)) return [];

  const main = [...new Map([...pools.get("lunch")!, ...pools.get("dinner")!].map((meal) => [meal.id, meal])).values()];
  const shares = proteinShares(profile.dietPreference, main);
  const byKind = new Map([...shares.keys()].map((kind) => [kind, main.filter((meal) => proteinOf(meal) === kind)]));
  const planned = new Map([...shares.keys()].map((kind) => [kind, 0]));
  const month = new Month(prefs.favoriteMealIds ?? favoriteMealIds, prefs.foodLikes ?? [], treatsPerWeek(profile), profile.startDate, profile.dietPreference === "vegetarian", isGaining(profile), tasteScorer(prefs));

  const days: DailyPlan[] = [];
  for (let from = 0; from < PLAN_DAYS; from += 7) {
    const length = Math.min(7, PLAN_DAYS - from);
    const kept = prefs.kept?.slice(from, from + 7) ?? [];
    if (kept.length === length) {
      const ids = kept.flatMap((day) => day.meals.map((m) => m.mealId));
      month.keep(from / 7, ids);
      for (const day of kept) for (const m of day.meals.filter((x) => isMainSlot(x.slot))) {
        const kind = main.find((meal) => meal.id === m.mealId);
        if (kind && planned.has(proteinOf(kind))) planned.set(proteinOf(kind), planned.get(proteinOf(kind))! + 1);
      }
      days.push(...kept);
      continue;
    }
    const list = Array.from({ length }, (_, day) => day);
    month.startWeek(from / 7, length);
    const eaten = new Map<number, Set<string>>([[-1, new Set(days.at(-1)?.meals.map((m) => m.mealId))]]);
    const picked = new Map<string, Meal>();
    const place = (choices: Choice[], places: Place[], fixed?: ReadonlyMap<Place, Meal>) => {
      for (const [{ day, slot }, meal] of layOut(choices, places, eaten, fixed)) {
        picked.set(`${day}:${slot}`, meal);
        eaten.set(day, new Set([...(eaten.get(day) ?? []), meal.id]));
      }
    };

    // Lunches and dinners: each plate goes to the protein that is furthest behind its share of the month.
    const plates = new Map([...shares.keys()].map((kind) => [kind, 0]));
    for (let plate = 0; plate < length * 2; plate++) {
      const sofar = [...planned.values()].reduce((sum, n) => sum + n, 0) + 1;
      const room = [...shares.keys()].filter((kind) => plates.get(kind)! < byKind.get(kind)!.length * MAX_PER_WEEK);
      const next = (room.length ? room : [...shares.keys()]).sort((a, b) => shares.get(b)! * sofar - planned.get(b)! - (shares.get(a)! * sofar - planned.get(a)!))[0];
      plates.set(next, plates.get(next)! + 1);
      planned.set(next, planned.get(next)! + 1);
    }
    // Every dinner that is cooked for two needs a kind of protein with two plates to give.
    const wanted = Math.round((PAIRS_PER_WEEK * length) / 7);
    const twice = new Map([...plates].map(([kind, count]) => [kind, count >= 5 ? Math.floor(count * 0.3) : 0]));
    const reheats = (kind: MealProtein) => byKind.get(kind)!.filter(isBatchable).length;
    for (let i = [...twice].reduce((sum, [kind, n]) => sum + (kind === "seafood" ? 0 : Math.min(n, reheats(kind))), 0); i < wanted; i++) {
      const spare = (kind: MealProtein) => plates.get(kind)! - 2 * twice.get(kind)! - (kind === "seafood" ? 10 : 0);
      const next = [...plates.keys()].filter((kind) => plates.get(kind)! >= 2 * twice.get(kind)! + 2 && reheats(kind) > twice.get(kind)!).sort((a, b) => spare(b) - spare(a))[0];
      if (next) twice.set(next, twice.get(next)! + 1);
    }
    const choices = [...plates].filter(([, count]) => count > 0).flatMap(([kind, count]) => {
      return month.choose(byKind.get(kind)!, count, count - twice.get(kind)!);
    });
    const pairs = pairUp(choices, length, wanted);
    const taken = new Set([...pairs.keys()].map(({ day, slot }) => `${day}:${slot}`));
    place(choices, list.flatMap((day) => [{ day, slot: "lunch" as const }, { day, slot: "dinner" as const }]).filter(({ day, slot }) => !taken.has(`${day}:${slot}`)), pairs);

    for (const slot of slots.filter((s) => !isMainSlot(s))) {
      const pool = pools.get(slot)!;
      place(month.choose(pool, length, Math.max(Math.ceil(length / MAX_PER_WEEK), Math.min(length, 2)), MAX_LOVED), list.map((day) => ({ day, slot })));
    }

    for (const day of list) {
      days.push({
        dayNumber: from + day + 1,
        date: addDays(profile.startDate, from + day),
        meals: slots.map((slot): PlannedMeal => {
          const { id } = picked.get(`${day}:${slot}`)!;
          return { slot, mealId: id, originalMealId: id, swapCount: 0, eaten: false };
        }),
      });
    }
  }
  return markBatches(days);
}
