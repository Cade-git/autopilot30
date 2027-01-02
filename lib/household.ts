import { isMeatless } from "./eatingStyle";
import { MEALS } from "./data/library";
import { dislikesIn, isFoodPrefList, nameDislikes, normalizeFoodPrefList } from "./logic/foodPrefs";
import { mealFoods } from "./logic/inventory";
import { mealsForSlot } from "./mealPool";
import { totalMinutes } from "./mealTime";
import { getMeal, mealExists } from "./plan";
import { portionFor } from "./portions";
import type { AppState, DailyPlan, Household, HouseholdPerson, Meal, MealSlot, PlateSize, PlannedMeal } from "./types";

/**
 * Cooking for more than one. The plan stays one person's own. Others at the table get a plate of the same dish: at
 * their own size when they use the app themselves, or a small, regular or large one. Whoever can't eat the dish gets a
 * side swap. Everything here is worked out from the plan, so nothing extra has to be kept in step.
 */

export const MAX_PEOPLE = 4;
export const NAME_MAX = 24;
export const PLATES: { id: PlateSize; label: string }[] = [{ id: "small", label: "Small" }, { id: "regular", label: "Regular" }, { id: "large", label: "Large" }];

/** A plate, by meal. Only used to size a serving, and never shown as anybody's target. */
const PLATE_KCAL: Record<PlateSize, Record<MealSlot, number>> = {
  small: { breakfast: 250, lunch: 320, dinner: 380, snack: 150 },
  regular: { breakfast: 370, lunch: 480, dinner: 570, snack: 200 },
  large: { breakfast: 500, lunch: 650, dinner: 760, snack: 250 },
};

type Table = Pick<AppState, "household" | "linked">;

export const cleanName = (name: string) => name.replace(/[\p{Cc}\p{Cf}<>]/gu, "").replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
export const peopleOf = (s: Table): HouseholdPerson[] => s.household?.people ?? [];
/** Everyone who eats dinner, this person included. */
export const householdSize = (s: Table) => peopleOf(s).length + 1;
export const nameOf = (s: Table, person: HouseholdPerson): string => s.linked?.[person.id]?.name || person.name || `Person ${peopleOf(s).findIndex((p) => p.id === person.id) + 2}`;

export function isHousehold(v: unknown): v is Household {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
  const { people, breakfast, lunch, me, invited } = v as Record<string, unknown>;
  const flag = (x: unknown) => x === undefined || typeof x === "boolean";
  return Array.isArray(people) && people.length < MAX_PEOPLE && people.every(isPerson) && new Set(people.map((p) => p.id)).size === people.length &&
    flag(breakfast) && flag(lunch) && flag(invited) && (me === undefined || (typeof me === "string" && me.length <= NAME_MAX));
}
function isPerson(v: unknown): v is HouseholdPerson {
  if (typeof v !== "object" || v === null) return false;
  const p = v as Record<string, unknown>;
  return typeof p.id === "string" && /^[a-z0-9]{1,12}$/.test(p.id) && typeof p.name === "string" && p.name.length <= NAME_MAX &&
    PLATES.some(({ id }) => id === p.plate) && isFoodPrefList(p.avoid) && (p.avoid as string[]).length <= MAX_AVOID && (p.vegetarian === undefined || typeof p.vegetarian === "boolean") &&
    (p.permitted === undefined || typeof p.permitted === "boolean") && (p.joined === undefined || typeof p.joined === "boolean");
}

/** Only what may be kept: somebody's name and food preferences need the cook's word that they are fine with it. */
export function keepPermitted(household: Household | undefined): Household | undefined {
  if (!household) return undefined;
  return { ...household, people: household.people.map((p) => (p.permitted || (!p.name && !p.avoid.length && !p.vegetarian) ? p : { ...p, name: "", avoid: [], vegetarian: undefined })) };
}
/** A copy of what the server said, which could have been damaged on the device. */
export const isLinked = (v: unknown): v is AppState["linked"] =>
  typeof v === "object" && v !== null && !Array.isArray(v) && Object.values(v).every((p: unknown) => {
    const { name, avoid, dinners } = (p ?? {}) as Record<string, unknown>;
    return typeof name === "string" && isFoodPrefList(avoid) && typeof dinners === "object" && dinners !== null &&
      Object.values(dinners).every((d) => Array.isArray(d) && typeof d[0] === "string" && typeof d[1] === "number" && d[1] > 0);
  });
/** One saved value has to stay small, see food_state. */
export const MAX_AVOID = 12;

export const newPerson = (id = Math.random().toString(36).slice(2, 10) || "p"): HouseholdPerson => ({ id, name: "", plate: "regular", avoid: [] });

/** The same household with this many people, keeping the ones that were there first. */
export function withSize(household: Household | undefined, size: number): Household | undefined {
  const count = Math.max(0, Math.min(MAX_PEOPLE, Math.round(size)) - 1);
  const people = [...(household?.people ?? [])];
  while (people.length < count) people.push(newPerson());
  const next = { ...household, people: people.slice(0, count) };
  return next.people.length || next.me || next.invited ? next : undefined;
}

export const isSharedSlot = (household: Household | undefined, slot: MealSlot): boolean =>
  !!household?.people.length && (slot === "dinner" || (slot === "lunch" && !!household.lunch) || (slot === "breakfast" && !!household.breakfast));

/** What somebody can't or won't eat: their own answers when they joined, otherwise what was filled in for them. */
export function needsOf(s: Table, person: HouseholdPerson): { avoid: string[]; vegetarian: boolean } {
  const own = s.linked?.[person.id];
  return { avoid: normalizeFoodPrefList([...person.avoid, ...(own?.avoid ?? [])]), vegetarian: !!(own?.vegetarian || person.vegetarian) };
}

const eats = (meal: Meal, { avoid, vegetarian }: { avoid: string[]; vegetarian: boolean }) => !dislikesIn(meal, avoid).length && (!vegetarian || isMeatless(meal));

/** Why a dish isn't for somebody, in words that finish "Sam's plate, because ...". */
function whyNot(meal: Meal, { avoid }: { avoid: string[] }): string {
  const found = dislikesIn(meal, avoid);
  return found.length ? `this has ${nameDislikes(found)}` : "this has meat or fish";
}

/** Steady for a date and person, so the side doesn't change every time the screen is drawn. */
function turn(text: string): number {
  let hash = 7;
  for (let i = 0; i < text.length; i++) hash = (Math.imul(hash, 31) + text.charCodeAt(i)) >>> 0;
  return hash;
}

const sides = new Map<string, string | null>();
/** Something for one person that is quick to make beside the shared dish and uses the most of the same food. */
function sideFor(day: DailyPlan, slot: MealSlot, main: Meal, person: HouseholdPerson, needs: { avoid: string[]; vegetarian: boolean }): Meal | null {
  const key = [MEALS.length, day.date, slot, main.id, person.id, needs.vegetarian, ...needs.avoid].join("|");
  if (!sides.has(key)) {
    const uses = new Set(mealFoods(main).map((food) => food.key));
    const pool = mealsForSlot(slot, { dietPreference: needs.vegetarian ? "vegetarian" : "everything" }, needs.avoid).filter((meal) => meal.id !== main.id && eats(meal, needs));
    const score = (meal: Meal) => mealFoods(meal).filter((food) => uses.has(food.key)).length - Math.max(0, totalMinutes(meal) - 20) / 10;
    const best = [...pool].sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id)).slice(0, 5);
    if (sides.size > 500) sides.clear();
    sides.set(key, best.length ? best[turn(day.date + person.id) % best.length].id : null);
  }
  const id = sides.get(key);
  return id ? getMeal(id) : null;
}

export interface Plate {
  person: HouseholdPerson;
  name: string;
  /** What is on it. */
  meal: Meal;
  portion: number;
  /** same: the shared dish. side: something else, cooked here. own: from their own plan, not cooked or bought here. */
  kind: "same" | "side" | "own";
  /** For a side: why. */
  why?: string;
}

/** Everybody else's plate at one meal. Empty when they eat alone, or out. */
export function platesFor(s: Table, day: DailyPlan, slot: MealSlot, planned: PlannedMeal | undefined = day.meals.find((m) => m.slot === slot)): Plate[] {
  if (!isSharedSlot(s.household, slot) || !planned || planned.fastFoodOrderId || !mealExists(planned.mealId)) return [];
  const main = getMeal(planned.mealId);
  return peopleOf(s).flatMap((person): Plate[] => {
    const own = s.linked?.[person.id];
    // With their own account their breakfasts and lunches are their own.
    if (own && slot !== "dinner") return [];
    const name = nameOf(s, person);
    const dinner = own?.dinners[day.date];
    if (dinner && dinner[0] === main.id) return [{ person, name, meal: main, portion: dinner[1], kind: "same" }];
    const needs = needsOf(s, person);
    if (dinner && !eats(main, needs)) return mealExists(dinner[0]) ? [{ person, name, meal: getMeal(dinner[0]), portion: dinner[1], kind: "own" }] : [];
    const size = (meal: Meal) => portionFor(meal, PLATE_KCAL[person.plate][slot]);
    if (eats(main, needs)) return [{ person, name, meal: main, portion: size(main), kind: "same" }];
    const side = sideFor(day, slot, main, person, needs);
    return side ? [{ person, name, meal: side, portion: size(side), kind: "side", why: whyNot(main, needs) }] : [];
  });
}

/** What is bought and cooked here beside this person's own plate. */
export const cookedFor = (s: Table) => (day: DailyPlan, slot: MealSlot): { mealId: string; portion: number }[] =>
  platesFor(s, day, slot).filter((plate) => plate.kind !== "own").map(({ meal, portion }) => ({ mealId: meal.id, portion }));

/** For somebody who joined: this dinner is bought and cooked by the household. */
export const isCookedForMe = (s: Pick<AppState, "sharedDinners">, date: string, planned: Pick<PlannedMeal, "slot" | "mealId">): boolean =>
  planned.slot === "dinner" && s.sharedDinners?.[date] === planned.mealId;

/** Whether everybody at the table can eat a meal. Vegetarians aren't counted: they get a side swap. */
export const nobodyAvoids = (s: Table, meal: Meal): boolean => peopleOf(s).every((person) => !dislikesIn(meal, needsOf(s, person).avoid).length);

/** What not to offer for a meal: their own dislikes, and everybody else's when they eat it too. */
export const dislikesAt = (s: Table & Pick<AppState, "foodDislikes">, slot: MealSlot): string[] =>
  isSharedSlot(s.household, slot) ? normalizeFoodPrefList([...s.foodDislikes, ...peopleOf(s).flatMap((person) => needsOf(s, person).avoid)]) : s.foodDislikes;

/** One meal for everybody, as the meal card shows it. */
export interface MealTable {
  /** Everybody at home for it, this person included. */
  count: number;
  /** Set when somebody else cooks it. */
  cook?: string;
  plates: { id: string; name: string; portion: number; /** When it isn't the dish itself. */ meal?: Meal; why?: string; own?: boolean }[];
  /** Servings of the dish to cook, with what is saved for tomorrow. */
  total: number;
  saved: number;
  /** Plates of the dish to cook: tonight's and tomorrow's lunches. */
  cooked: number;
  lunches: number;
}

/** `saved`: tomorrow's lunch, cooked along. */
export function tableFor(s: Table & Pick<AppState, "plan">, day: DailyPlan, slot: MealSlot, portion: number, saved = 0): MealTable | null {
  const plates = platesFor(s, day, slot);
  if (!plates.length) return null;
  const dish = day.meals.find((m) => m.slot === slot)!.mealId;
  const sameAs = (list: Plate[]) => list.filter((p) => p.kind === "same" && p.meal.id === dish);
  const sum = (list: Plate[]) => list.reduce((all, p) => all + p.portion, 0);
  const next = saved > 0 ? s.plan.find((d) => d.dayNumber === day.dayNumber + 1) : undefined;
  const lunch = next ? sameAs(platesFor(s, next, "lunch")) : [];
  const later = saved + sum(lunch);
  const lunches = saved > 0 ? 1 + lunch.length : 0;
  return {
    count: plates.length + 1,
    plates: plates.map((p) => ({ id: p.person.id, name: p.name, portion: p.portion, ...(p.kind === "same" ? {} : { meal: p.meal, why: p.why, own: p.kind === "own" }) })),
    total: portion + sum(sameAs(plates)) + later,
    saved: later,
    cooked: 1 + sameAs(plates).length + lunches,
    lunches,
  };
}
