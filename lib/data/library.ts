import { getEstimate } from "../offPlan";
import type { FastFoodOrder, Meal } from "../types";
import { currentMealId, currentOrderId } from "./legacyMeals";

/**
 * The meal library and the fast food orders, as they came from the database (GET /api/library, or lib/server/library.ts
 * on our server). Meals are data, not code: a new row in the `meals` table reaches everybody without a release.
 *
 * MEALS and FAST_FOOD are filled in place, so everything that holds on to them sees the current library. They are empty
 * until setLibrary has run. The store waits for that before it shows a plan.
 */
export interface Library {
  /** Changes whenever a row does. */
  version: string;
  meals: Meal[];
  fastFood: FastFoodOrder[];
}

/** What may be planned and offered. */
export const MEALS: Meal[] = [];
export const FAST_FOOD: FastFoodOrder[] = [];

/** Everything that can be shown, retired meals included: old days still name them. */
const mealsById = new Map<string, Meal>();
const ordersById = new Map<string, FastFoodOrder>();
let version = "";
let revision = 0;

export const libraryVersion = () => version;
export const libraryLoaded = () => MEALS.length > 0;
/** Goes up each time the library changes, so anything worked out from it knows when to start over. */
export const libraryRevision = () => revision;

export function setLibrary(next: Library): void {
  mealsById.clear();
  ordersById.clear();
  for (const meal of next.meals) mealsById.set(meal.id, meal);
  for (const order of next.fastFood) ordersById.set(order.id, order);
  MEALS.splice(0, MEALS.length, ...next.meals.filter((meal) => !meal.retired));
  FAST_FOOD.splice(0, FAST_FOOD.length, ...next.fastFood.filter((order) => !order.retired));
  version = next.version;
  revision += 1;
}

/** Any library meal, also by an id from before the library moved to the database. */
export const libraryMeal = (id: string): Meal | undefined => mealsById.get(id) ?? mealsById.get(currentMealId(id));
/** An order, or a quick estimate of something else they ate. */
export const getFastFood = (id: string): FastFoodOrder | undefined => getEstimate(id) ?? ordersById.get(id) ?? ordersById.get(currentOrderId(id));

/** Something worked out from the library once, and again only after the library changed. */
export function fromLibrary<T>(make: () => T): () => T {
  let made: { at: number; value: T } | null = null;
  return () => {
    if (made?.at !== revision) made = { at: revision, value: make() };
    return made!.value;
  };
}
