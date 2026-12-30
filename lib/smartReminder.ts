import { addDays, daysBetween, parseDateKey } from "./dates";
import { DATES_NOTE, shelfLife } from "./freshness";
import { cookedFor, isCookedForMe } from "./household";
import { swapGroups, toThaw } from "./kitchen";
import { bestBy, mealFoods, missingFoods, onHand } from "./logic/inventory";
import type { TonightKitchen } from "./logic/pushSchedule";
import { targetsOn } from "./checkin";
import { getMeal, SLOT_LABEL } from "./plan";
import { dayPortions } from "./portions";
import type { AppState, MealSlot } from "./types";

export interface SmartReminder { title: string; body: string; url: string }

const listed = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
const boughtWhen = (date: string, today: string) =>
  date === today ? "today" : daysBetween(date, today) < 7
    ? parseDateKey(date).toLocaleDateString("en-US", { weekday: "long" })
    : `on ${parseDateKey(date).toLocaleDateString("en-US", { month: "long", day: "numeric" })}`;

/**
 * The one reminder a day about food at home, worked out from what is in the kitchen at that moment: food that was eaten
 * since is simply not there any more. It always comes with a meal the person would be offered in the app, for their
 * eating style, dislikes and calories. Without one there is no reminder.
 */
export function smartReminder(s: AppState, today: string): SmartReminder | null {
  const thaw = toThaw(s, today);
  if (thaw) {
    return {
      title: "Thaw it for tomorrow",
      body: `Move the ${listed(thaw.foods)} from the freezer to the fridge today, for tomorrow's ${thaw.meal}.`,
      url: "/today",
    };
  }

  const day = s.plan.find((d) => d.date === today);
  const slot = (["dinner", "lunch"] as MealSlot[]).find((id) => day?.meals.some((m) => m.slot === id && !m.eaten && !m.fastFoodOrderId));
  if (!day || !slot) return null;
  const stock = s.stock ?? {};
  const soon = Object.entries(stock)
    .filter(([key, item]) => !item.frozenOn && onHand(stock, key, today) > 0 && shelfLife(item.name, item.aisle))
    .map(([key, item]) => ({ key, item, until: bestBy(item)! }))
    .filter(({ until }) => until <= addDays(today, 1))
    // The food that costs the most to throw away comes first.
    .sort((a, b) => Number(!!shelfLife(b.item.name, b.item.aisle)?.meat) - Number(!!shelfLife(a.item.name, a.item.aisle)?.meat) || a.until.localeCompare(b.until));

  for (const { key, item, until } of soon) {
    // The plan already uses it in time.
    const planned = s.plan.some((d) => d.date >= today && d.date <= until &&
      d.meals.some((m) => !m.eaten && !m.fastFoodOrderId && mealFoods(getMeal(m.mealId)).some((food) => food.key === key)));
    if (planned) continue;
    const { have, one } = swapGroups(s, today, slot, today, key);
    const idea = have[0] ?? one.find(({ missing }) => !missing.includes(item.name));
    if (!idea) continue;
    return {
      title: `${SLOT_LABEL[slot]} idea: ${idea.meal.name}`,
      body: `The ${item.name} you bought ${boughtWhen(item.boughtOn, today)} may need using soon. This fits your plan for today. ${DATES_NOTE}`,
      url: `/today?swap=${slot}`,
    };
  }
  return null;
}

/** For "Tonight's dinner": what isn't at home yet, counting tomorrow's lunch when it is cooked along. */
export function tonightKitchen(s: AppState, today: string, withThaw: boolean): TonightKitchen | null {
  const day = s.plan.find((d) => d.date === today);
  const dinner = day?.meals.find((m) => m.slot === "dinner");
  if (!day || !dinner || dinner.fastFoodOrderId || !s.targets || isCookedForMe(s, today, dinner)) return null;
  const portionOn = (d: typeof day, slot: MealSlot) => {
    const { calorieTarget, proteinFloorG } = targetsOn({ ...s, targets: s.targets! }, d.date);
    return dayPortions(d, calorieTarget, proteinFloorG)[slot].portion;
  };
  const tomorrow = dinner.batchRole === "cook" ? s.plan.find((d) => d.dayNumber === day.dayNumber + 1) : undefined;
  const portion = portionOn(day, "dinner") + (tomorrow?.meals.some((m) => m.slot === "lunch" && m.batchRole === "leftover") ? portionOn(tomorrow, "lunch") : 0);
  const thaw = withThaw ? toThaw(s, today) : null;
  const plates = [{ mealId: dinner.mealId, portion }, ...cookedFor(s)(day, "dinner")];
  const same = plates.filter(({ mealId }) => mealId === dinner.mealId).reduce((sum, plate) => sum + plate.portion, 0);
  const missing = [{ mealId: dinner.mealId, portion: same }, ...plates.filter(({ mealId }) => mealId !== dinner.mealId)]
    .flatMap((plate) => missingFoods(getMeal(plate.mealId), plate.portion, s.stock ?? {}, today).map((food) => food.name));
  return { missing: [...new Set(missing)], ...(thaw ? { thaw } : {}) };
}
