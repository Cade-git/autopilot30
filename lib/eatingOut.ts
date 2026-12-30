import { FAST_FOOD } from "./data/fastFood";
import { contentsOf } from "./data/fastFoodContents";
import { mealAllowedByPrefs } from "./logic/foodPrefs";
import { fastFoodAllowed } from "./plan";
import type { DietPreference, FastFoodOrder, Meal } from "./types";

export interface EatingOutBudget {
  remainingCalories: number;
  remainingProteinG: number;
}

export interface RankedEatingOutOrder {
  order: FastFoodOrder;
  fitsBudget: boolean;
  proteinGap: number;
}

/** "No cheese" and a lettuce wrap say what is not in it, and the chain's name isn't food. */
const inOrder = (order: FastFoodOrder) =>
  `${order.order}, ${order.tip ?? ""}`.replace(/\([^)]*\bno\b[^)]*\)|\blettuce wraps?\b|\bunwich\b/gi, "").split(/[,;]/).map((part) => part.trim()).filter((part) => part && !/^no\b|\bnone$/i.test(part));

const orderAsMeal = (order: FastFoodOrder): Meal => ({
  id: order.id,
  name: "",
  slot: "lunch",
  prepMinutes: 0,
  calories: order.calories,
  proteinG: order.proteinG,
  carbs: 0,
  fat: 0,
  fiber: 0,
  tags: [
    ...(order.vegetarian ? (["vegetarian"] as const) : []),
    ...(order.containsPork ? (["contains_pork"] as const) : []),
  ],
  ingredients: [
    ...inOrder(order),
    ...contentsOf(order.id),
    ...(order.protein && order.protein !== "vegetarian" ? [order.protein] : []),
    ...(order.containsSeafood ? ["fish"] : []),
  ].map((name) => ({ name, qty: 1, unit: "count", aisle: "pantry_frozen" as const })),
  steps: [],
});

export function fastFoodAllowedByPrefs(order: FastFoodOrder, foodDislikes: readonly string[] | undefined): boolean {
  return mealAllowedByPrefs(orderAsMeal(order), foodDislikes);
}

export function remainingDayBudget(
  calorieTarget: number,
  proteinFloorG: number,
  eatenCalories: number,
  eatenProteinG: number,
): EatingOutBudget {
  return {
    remainingCalories: Math.max(0, Math.round(calorieTarget - eatenCalories)),
    remainingProteinG: Math.max(0, Math.round(proteinFloorG - eatenProteinG)),
  };
}

export function orderFitsBudget(order: FastFoodOrder, budget: EatingOutBudget): boolean {
  return order.calories <= budget.remainingCalories;
}

/** Diet, dislike, and remaining-calorie filter. Fitting high-protein orders rank first. */
export function rankEatingOutOrders(
  diet: DietPreference,
  foodDislikes: readonly string[] | undefined,
  budget: EatingOutBudget,
  orders: readonly FastFoodOrder[] = FAST_FOOD,
): RankedEatingOutOrder[] {
  return orders
    .filter((order) => fastFoodAllowed(order, diet) && fastFoodAllowedByPrefs(order, foodDislikes))
    .map((order) => ({
      order,
      fitsBudget: orderFitsBudget(order, budget),
      proteinGap: Math.max(0, budget.remainingProteinG - order.proteinG),
    }))
    .sort(
      (a, b) =>
        Number(b.fitsBudget) - Number(a.fitsBudget) ||
        a.proteinGap - b.proteinGap ||
        b.order.proteinG - a.order.proteinG ||
        a.order.calories - b.order.calories ||
        a.order.id.localeCompare(b.order.id),
    );
}

/** Grams of protein in every 100 calories. */
export const proteinPer100 = (order: Pick<FastFoodOrder, "calories" | "proteinG">) => Math.round((order.proteinG / order.calories) * 1000) / 10;

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
/** Finds a chain however it is typed: "mcdonalds", "chick fil a", "Panera". */
export function searchOrders(rows: readonly RankedEatingOutOrder[], query: string): RankedEatingOutOrder[] {
  const wanted = plain(query);
  if (!wanted) return [...rows];
  const byChain = rows.filter(({ order }) => plain(order.chain).includes(wanted));
  return byChain.length ? byChain : rows.filter(({ order }) => plain(order.order).includes(wanted));
}

export function topEatingOutPicks(
  diet: DietPreference,
  foodDislikes: readonly string[] | undefined,
  budget: EatingOutBudget,
  limit = 3,
): FastFoodOrder[] {
  return rankEatingOutOrders(diet, foodDislikes, budget)
    .filter((row) => row.fitsBudget)
    .slice(0, limit)
    .map((row) => row.order);
}
