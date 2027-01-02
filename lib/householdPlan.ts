import { isBatchable, isCooked, markBatches } from "./batch";
import { buildPersonalizedPlan, recipePlanOf } from "./demoPlan";
import { isMeatless } from "./eatingStyle";
import { weekIndexFor } from "./groceries";
import { dislikesAt, isSharedSlot, MAX_PEOPLE, newPerson, nobodyAvoids, peopleOf } from "./household";
import type { HouseholdView } from "./householdView";
import { groceryItems, keepTicks, settlePlan, toggleGroceryItem } from "./kitchen";
import { isCustomRecipeId } from "./logic/customRecipes";
import { dislikesIn } from "./logic/foodPrefs";
import { getMeal, mealExists } from "./plan";
import { MAX_PER_WEEK } from "./planner";
import { portionFor } from "./portions";
import type { AppState, DailyPlan, HouseholdPerson, MealSlot, PlannedMeal } from "./types";

/** Puts a dish on a day as if it had been planned there, so the rest of that day is sized around it. */
const plate = (m: PlannedMeal, mealId: string): PlannedMeal => ({
  slot: m.slot, mealId, originalMealId: mealId, swapCount: 0, eaten: false,
  ...(m.portion === undefined ? {} : { portion: portionFor(getMeal(mealId), m.portion * getMeal(m.mealId).calories) }),
});
const put = (day: DailyPlan, slot: MealSlot, mealId: string): DailyPlan => ({ ...day, meals: day.meals.map((m) => (m.slot === slot ? plate(m, mealId) : m)) });
const open = (m: PlannedMeal | undefined): m is PlannedMeal => !!m && !m.eaten && !m.fastFoodOrderId;

/**
 * Shared meals still to come that somebody at the table avoids make way for ones everybody eats. A meal this person
 * swapped in or wrote themselves stays, and so does everything when nothing suits everybody: then the one who can't eat
 * it gets a side swap.
 */
export function fitHousehold(s: AppState, today: string): AppState {
  if (!s.profile || !s.targets || !peopleOf(s).length) return s;
  const clash = (day: DailyPlan, m: PlannedMeal) =>
    day.date >= today && isSharedSlot(s.household, m.slot) && open(m) && !isCooked(s.plan, s.cooked, day.dayNumber, m) && m.swapCount === 0 && !isCustomRecipeId(m.mealId) && mealExists(m.mealId) && !nobodyAvoids(s, getMeal(m.mealId));
  if (!s.plan.some((day) => day.meals.some((m) => clash(day, m)))) return s;
  const foodDislikes = dislikesAt(s, "dinner");
  const { plan: fresh } = buildPersonalizedPlan(s.profile, { ...s, foodDislikes, recipePlan: { ...recipePlanOf(s), mode: "off" } });
  if (!fresh.length) return s;
  const plan = [...s.plan];
  let changed = false;
  for (const [i, day] of s.plan.entries()) {
    for (const { slot } of day.meals.filter((m) => clash(day, m))) {
      const inWeek = (id: string) => plan.filter((d) => weekIndexFor(d.dayNumber) === weekIndexFor(day.dayNumber)).reduce((sum, d) => sum + d.meals.filter((m) => m.mealId === id).length, 0);
      const cooks = plan[i].meals.find((m) => m.slot === slot)?.batchRole === "cook";
      const options = [...new Set(fresh.map((_, n) => fresh[(i + n) % fresh.length].meals.find((m) => m.slot === slot)?.mealId))]
        .filter((id): id is string => !!id && nobodyAvoids(s, getMeal(id)) && !dislikesIn(getMeal(id), s.foodDislikes).length && !plan[i].meals.some((m) => m.mealId === id));
      const room = options.filter((id) => inWeek(id) < MAX_PER_WEEK);
      // Tonight's leftovers are tomorrow's lunch, so the new dish has to be one that keeps, and there are two of it.
      const next = plan[i + 1];
      const lunch = cooks ? next?.meals.find((m) => m.slot === "lunch") : undefined;
      const twice = open(lunch) ? room.find((id) => isBatchable(getMeal(id)) && inWeek(id) === 0 && !next.meals.some((m) => m.mealId === id)) : undefined;
      const mealId = twice ?? room[0] ?? options[0];
      if (!mealId) continue;
      plan[i] = put(plan[i], slot, mealId);
      if (twice) plan[i + 1] = put(next, "lunch", mealId);
      changed = true;
    }
  }
  return changed ? settlePlan({ ...s, plan: markBatches(plan, s.cooked) }, today) : s;
}

export interface SharedDinner { date: string; mealId: string }

/**
 * Puts the household's dinners on the plan of somebody who joined. Each date is done once per dish, so a dinner they
 * swap afterwards stays swapped. A dish they avoid or can't eat isn't taken over: they keep their own dinner.
 */
export function adoptDinners(s: AppState, dinners: readonly SharedDinner[], today: string): AppState {
  if (!s.profile || !s.targets || !s.plan.length) return s;
  const taken: Record<string, string> = Object.fromEntries(Object.entries(s.sharedDinners ?? {}).filter(([date]) => date >= s.plan[0].date));
  let changed = !s.sharedDinners;
  const plan = [...s.plan];
  for (const { date, mealId } of dinners) {
    const i = plan.findIndex((d) => d.date === date);
    const planned = plan[i]?.meals.find((m) => m.slot === "dinner");
    if (date < today || !open(planned) || taken[date] === mealId || !mealExists(mealId)) continue;
    const meal = getMeal(mealId);
    if (dislikesIn(meal, s.foodDislikes).length || (s.profile.dietPreference === "vegetarian" && !isMeatless(meal))) {
      // They had taken over the dish that was there before. That one isn't cooked any more.
      if (taken[date] !== undefined && planned.mealId === taken[date]) plan[i] = ownDinner(s, plan, i);
      changed ||= taken[date] !== undefined;
      delete taken[date];
      continue;
    }
    plan[i] = { ...plan[i], meals: plan[i].meals.map((m) => (m === planned ? plate(m, mealId) : m)) };
    for (const m of plan[i].meals) if (m.slot !== "dinner" && m.mealId === mealId && open(m) && !isCooked(plan, s.cooked, plan[i].dayNumber, m)) plan[i] = put(plan[i], m.slot, otherMeal(s, plan, i, m.slot, mealId));
    // The cook makes tonight's plate, not a second one for this person's lunch.
    if (plan[i + 1]?.meals.some((m) => m.slot === "lunch" && m.mealId === mealId && open(m))) plan[i + 1] = put(plan[i + 1], "lunch", otherMeal(s, plan, i + 1, "lunch", mealId));
    taken[date] = mealId;
    changed = true;
  }
  return changed ? settlePlan({ ...s, sharedDinners: taken, plan: markBatches(plan, s.cooked) }, today) : s;
}

let made: { key: string; plan: DailyPlan[] } | null = null;
/** What their own plan would have been. */
function freshPlan(s: AppState): DailyPlan[] {
  const key = JSON.stringify([s.profile, s.foodDislikes, s.foodLikes, s.favoriteMealIds, s.taste]);
  if (made?.key !== key) made = { key, plan: buildPersonalizedPlan(s.profile!, { ...s, recipePlan: { ...recipePlanOf(s), mode: "off" } }).plan };
  return made.plan;
}
/** A meal of their own for a slot, from a fresh plan. */
function otherMeal(s: AppState, plan: DailyPlan[], i: number, slot: MealSlot, not: string): string {
  const day = plan[i];
  const fresh = freshPlan(s);
  const used = new Set([not, ...[...day.meals, ...(plan[i - 1]?.meals ?? []), ...(plan[i + 1]?.meals ?? [])].map((m) => m.mealId)]);
  const ids = fresh.map((_, n) => fresh[(day.dayNumber - 1 + n) % fresh.length].meals.find((m) => m.slot === slot)?.mealId);
  return ids.find((id) => id && !used.has(id)) ?? day.meals.find((m) => m.slot === slot)!.mealId;
}
const ownDinner = (s: AppState, plan: DailyPlan[], i: number) => put(plan[i], "dinner", otherMeal(s, plan, i, "dinner", ""));

/** Left the household, or it is gone: dinners still to come are their own again. */
export function releaseDinners(s: AppState, today: string): AppState {
  if (!s.sharedDinners) return s;
  const plan = [...s.plan];
  if (s.profile && s.targets) {
    for (const [i, day] of plan.entries()) {
      const planned = day.meals.find((m) => m.slot === "dinner");
      if (day.date >= today && open(planned) && s.sharedDinners[day.date] === planned.mealId) plan[i] = ownDinner(s, plan, i);
    }
  }
  return settlePlan({ ...s, sharedDinners: undefined, plan: markBatches(plan, s.cooked) }, today);
}

/** Everything a new plan needs before it is shown: the household's dinners for somebody who joined, and meals everybody eats. */
export function setTable(s: AppState, dinners: readonly SharedDinner[], today: string): AppState {
  return fitHousehold(s.sharedDinners ? adoptDinners({ ...s, sharedDinners: {} }, dinners, today) : s, today);
}

/** Dinners a joined person's plan can take over. The cook's own recipes stay on the household page. */
export const dinnersToAdopt = (view: Pick<HouseholdView, "dinners">): SharedDinner[] => view.dinners.filter((d) => !d.recipe).map(({ date, mealId }) => ({ date, mealId }));

/**
 * What people who joined have for dinner. One that is over stays as this phone knew it: its food was bought for that
 * plate, and would be asked for again if its size changed afterwards.
 */
function platesOf(s: AppState, people: HouseholdView["people"], today: string): HouseholdView["people"] {
  const start = s.plan[0]?.date ?? today;
  return Object.fromEntries(Object.entries(people).map(([id, person]) => {
    const over = Object.entries(s.linked?.[id]?.dinners ?? {}).filter(([date]) => date >= start && date < today);
    const dinners = Object.entries({ ...person.dinners, ...Object.fromEntries(over) }).sort(([a], [b]) => (a < b ? -1 : 1));
    return [id, { ...person, dinners: Object.fromEntries(dinners) }];
  }));
}

/** Takes over what the server says about the household. `done`: checks that are now in this state. */
export function takeView(s: AppState, view: HouseholdView, today: string): { state: AppState; done: number[] } {
  let next = s;
  const before = new Set(Object.keys(s.linked ?? {}));
  if (view.role === "member") {
    // They are at somebody else's table now, so there isn't one of their own.
    if (next.household || next.linked) next = { ...next, household: undefined, linked: undefined };
    if (!next.sharedDinners) next = { ...next, sharedDinners: {} };
    next = adoptDinners(next, dinnersToAdopt(view), today);
  } else {
    if (next.sharedDinners) next = releaseDinners(next, today);
    const joined = Object.keys(view.people);
    const linked = platesOf(s, view.people, today);
    if (JSON.stringify(next.linked ?? {}) !== JSON.stringify(linked)) next = { ...next, linked: joined.length ? linked : undefined };
    // Somebody who left or was taken off is no longer at the table, and nothing about them stays.
    const gone = (p: HouseholdPerson) => (p.joined || before.has(p.id)) && !joined.includes(p.id);
    const seated = (next.household?.people ?? []).filter((p) => !gone(p));
    if (next.household && (seated.length !== next.household.people.length || seated.some((p) => !p.joined && joined.includes(p.id)))) {
      const people = seated.map((p) => (joined.includes(p.id) ? { ...p, joined: true } : p));
      next = { ...next, household: people.length || view.invites.length ? { ...next.household, people } : undefined };
    }
    const people = next.household?.people ?? [];
    const missing = joined.filter((id) => !people.some((p) => p.id === id));
    if (missing.length) next = { ...next, household: { ...next.household, people: [...people.filter((p) => joined.includes(p.id)), ...missing.map((id) => ({ ...newPerson(id), joined: true })), ...people.filter((p) => !joined.includes(p.id))].slice(0, MAX_PEOPLE - 1) } };
    const invited = joined.length > 0 || view.invites.length > 0;
    if (next.household && !!next.household.invited !== invited) next = { ...next, household: { ...next.household, invited: invited || undefined } };
    next = fitHousehold(next, today);
  }
  // First which ticks still stand on the new plan, then what was ticked on the shared list: that is about this plan.
  next = keepTicks(s, next, today);
  for (const check of view.checks) {
    if (check.planId !== next.planId) continue;
    const item = groceryItems(next, check.week, today).find((i) => i.key === check.key);
    if (item && item.checked !== check.checked) next = toggleGroceryItem(next, check.week, check.key, today);
  }
  return { state: next, done: view.checks.map((c) => c.seq) };
}
