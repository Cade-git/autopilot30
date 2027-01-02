import { targetsOn } from "./checkin";
import { WEEK_COUNT, weekRange } from "./groceries";
import { HOUSEHOLD_NOTICE_VERSION } from "./householdNotice";
import { cleanName, platesFor, type MealTable } from "./household";
import { addDays } from "./dates";
import { groceryItems } from "./kitchen";
import { isCustomRecipeId } from "./logic/customRecipes";
import { getMeal, mealExists } from "./plan";
import { dayPortions } from "./portions";
import type { AppState, Aisle, LinkedPerson, Meal } from "./types";

/**
 * What one person in a household gets to see of the others. Built on the server from everybody's saved plans. It holds
 * dinners, plates in servings, foods to avoid, names and groceries. Never a weight, a goal, a target or a log.
 */

/** The person whose plan the dinners come from. Others go by HouseholdPerson.id. */
export const COOK = "cook";
/** How far ahead dinners are shown to somebody who joined. */
const DAYS_SHOWN = 14;

export interface SharedItem { key: string; name: string; qty: number; unit: string; aisle: Aisle; checked: boolean }
export interface SharedList {
  who: string;
  name: string;
  planId: string;
  weeks: { week: number; from: string; to: string; items: SharedItem[] }[];
}
export interface SharedPlate { who: string; name: string; portion: number; /** Only when it isn't the dinner itself. */ meal?: { id: string; name: string } }
export interface SharedDinnerView {
  date: string;
  mealId: string;
  /** Only for the cook's own recipe, which nobody else's app knows. */
  recipe?: Meal;
  plates: SharedPlate[];
}
export interface HouseholdView {
  role: "none" | "cook" | "member";
  /** COOK, or the caller's plate. */
  me: string;
  cookName: string;
  /** For the cook: who joined, and which invitations are open. */
  people: Record<string, LinkedPerson>;
  invites: { person: string; expires: string }[];
  /** For somebody who joined. */
  dinners: SharedDinnerView[];
  shareOwn: boolean;
  /** For the cook: they agreed to the household notice as it is now. */
  optedIn: boolean;
  /** Everybody else's groceries. */
  lists: SharedList[];
  /** What others checked off the caller's own list. */
  checks: { seq: number; planId: string; week: number; key: string; checked: boolean }[];
}
export const NO_HOUSEHOLD: HouseholdView = { role: "none", me: "", cookName: "", people: {}, invites: [], dinners: [], shareOwn: true, optedIn: false, lists: [], checks: [] };

export interface HouseholdRows {
  /** For the cook: the versions of the notice they agreed to. */
  agreed?: string[];
  cook: string;
  members: { user: string; person: string; name: string; shareOwn: boolean }[];
  invites: { person: string; expires: string }[];
  checks: { seq: number; user: string; plan: string; week: number; key: string; checked: boolean }[];
}

const portionOf = (s: AppState, i: number) => {
  const { calorieTarget, proteinFloorG } = targetsOn({ targets: s.targets!, adjustments: s.adjustments }, s.plan[i].date);
  return dayPortions(s.plan[i], calorieTarget, proteinFloorG).dinner.portion;
};

/** The days of a grocery week that can be over by now. */
const WEEK_BEFORE = 6;

/** What the cook's app needs to know of somebody who joined. This week's list still counts its dinners that are over. */
export function linkedFrom(name: string, s: AppState | undefined, today: string): LinkedPerson {
  const dinners: LinkedPerson["dinners"] = {};
  const from = addDays(today, -WEEK_BEFORE);
  if (s?.targets) {
    for (const [i, day] of s.plan.entries()) {
      const dinner = day.meals.find((m) => m.slot === "dinner");
      if (day.date >= from && dinner && !dinner.fastFoodOrderId && !isCustomRecipeId(dinner.mealId)) dinners[day.date] = [dinner.mealId, portionOf(s, i)];
    }
  }
  return { name, avoid: s?.foodDislikes ?? [], ...(s?.profile?.dietPreference === "vegetarian" ? { vegetarian: true } : {}), dinners };
}

/** This week's list and the next one. */
function listOf(who: string, name: string, s: AppState, today: string, checks: HouseholdRows["checks"]): SharedList {
  const start = s.plan[0].date;
  const weeks = Array.from({ length: WEEK_COUNT }, (_, week) => {
    const { from, to } = weekRange(week);
    return { week, from: addDays(start, from - 1), to: addDays(start, to - 1) };
  }).filter((w) => w.to >= today).slice(0, 2);
  return {
    who, name, planId: s.planId,
    weeks: weeks.map((w) => ({
      ...w,
      items: groceryItems(s, w.week, today).map(({ key, name: item, qty, unit, aisle, checked }) => ({
        key, name: item, qty, unit, aisle, checked: checks.find((c) => c.plan === s.planId && c.week === w.week && c.key === key)?.checked ?? checked,
      })),
    })),
  };
}

/** `states` holds everybody's plan by user id, and is missing somebody who has none yet. */
export function householdView(me: string, rows: HouseholdRows, states: ReadonlyMap<string, AppState>, today: string): HouseholdView {
  const mine = rows.members.find((m) => m.user === me);
  if (!mine && rows.cook !== me) return NO_HOUSEHOLD;
  const people = Object.fromEntries(rows.members.map((m) => [m.person, linkedFrom(m.name, states.get(m.user), today)]));
  const saved = states.get(rows.cook);
  const cookName = cleanName(saved?.household?.me ?? "") || "Your cook";
  const cook = saved?.targets && saved.plan.length ? { ...saved, linked: people } : null;
  const checksFor = (user: string) => rows.checks.filter((c) => c.user === user);

  const dinners: SharedDinnerView[] = [];
  if (mine && cook) {
    for (const [i, day] of cook.plan.entries()) {
      const planned = day.meals.find((m) => m.slot === "dinner");
      if (day.date < today || dinners.length >= DAYS_SHOWN || !planned || planned.fastFoodOrderId || !mealExists(planned.mealId)) continue;
      const own = isCustomRecipeId(planned.mealId);
      dinners.push({
        date: day.date, mealId: planned.mealId, ...(own ? { recipe: getMeal(planned.mealId) } : {}),
        plates: [
          { who: COOK, name: cookName, portion: portionOf(cook, i) },
          ...platesFor(cook, day, "dinner").map((p) => ({ who: p.person.id, name: p.name, portion: p.portion, ...(p.kind === "same" ? {} : { meal: { id: p.meal.id, name: p.meal.name } }) })),
        ],
      });
    }
  }
  const lists = [
    ...(mine && cook ? [listOf(COOK, cookName, cook, today, checksFor(rows.cook))] : []),
    ...rows.members.flatMap((m) => {
      const s = states.get(m.user);
      return m.user !== me && m.shareOwn && s?.targets && s.plan.length ? [listOf(m.person, m.name, s, today, checksFor(m.user))] : [];
    }),
  ];
  return {
    role: mine ? "member" : "cook",
    me: mine?.person ?? COOK,
    cookName,
    people: mine ? {} : people,
    invites: mine ? [] : rows.invites,
    dinners,
    shareOwn: mine?.shareOwn ?? true,
    optedIn: !mine && !!rows.agreed?.includes(HOUSEHOLD_NOTICE_VERSION),
    lists,
    checks: checksFor(me).map(({ seq, plan, week, key, checked }) => ({ seq, planId: plan, week, key, checked })),
  };
}

/** Tonight's table for somebody who joined, as their own meal card shows it. Null when they have something else. */
export function memberTable(view: HouseholdView, date: string, mealId: string, portion: number): MealTable | null {
  const dinner = view.role === "member" ? view.dinners.find((d) => d.date === date && d.mealId === mealId) : undefined;
  if (!dinner) return null;
  const others = dinner.plates.filter((p) => p.who !== view.me);
  return {
    count: others.length + 1, cook: view.cookName, saved: 0, lunches: 0, cooked: 1 + others.filter((p) => !p.meal).length,
    total: portion + others.filter((p) => !p.meal).reduce((sum, p) => sum + p.portion, 0),
    plates: others.map((p) => ({ id: p.who, name: p.name, portion: p.portion, ...(p.meal ? { meal: getMeal(p.meal.id), own: true } : {}) })),
  };
}
