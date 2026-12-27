import type { MealSlot } from "../types";

export interface LoggedFood {
  id: string;
  name: string;
  brand?: string;
  servingSize: string;
  multiplier: number;
  calories: number;
  proteinG: number;
  carbs: number;
  fat: number;
  fiber: number;
  source: string;
  /** Only on a meal eaten out ("I ate out"), see lib/rebalance.ts. */
  offPlan?: {
    /** The planned meal it was eaten instead of. */
    slot?: MealSlot;
    /** What the day's other meals get since then. Only on the newest meal eaten out. */
    kcal?: Partial<Record<MealSlot, number>>;
  };
}

/** Per day. */
export const MAX_LOGGED_FOODS = 30;

export const SERVING_MULTIPLIERS = [0.5, 1, 1.5, 2] as const;
export type ServingMultiplier = (typeof SERVING_MULTIPLIERS)[number];

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

const SLOTS: readonly unknown[] = ["breakfast", "lunch", "dinner", "snack"] satisfies MealSlot[];
function isOffPlan(v: unknown): boolean {
  if (typeof v !== "object" || v === null) return false;
  const { slot, kcal } = v as { slot?: unknown; kcal?: unknown };
  return (slot === undefined || SLOTS.includes(slot)) &&
    (kcal === undefined || (typeof kcal === "object" && kcal !== null &&
      Object.entries(kcal).every(([k, n]) => SLOTS.includes(k) && isNumber(n) && n > 0 && n <= 10_000)));
}

export function isLoggedFood(v: unknown): v is LoggedFood {
  if (typeof v !== "object" || v === null) return false;
  const f = v as Record<string, unknown>;
  return (
    typeof f.id === "string" && f.id.length > 0 && f.id.length <= 80 &&
    typeof f.name === "string" && f.name.length > 0 && f.name.length <= 120 &&
    (f.brand === undefined || (typeof f.brand === "string" && f.brand.length <= 80)) &&
    typeof f.servingSize === "string" && f.servingSize.length <= 80 &&
    isNumber(f.multiplier) && f.multiplier > 0 && f.multiplier <= 8 &&
    ["calories", "proteinG", "carbs", "fat", "fiber"].every((k) => isNumber(f[k]) && (f[k] as number) >= 0 && (f[k] as number) <= 5000) &&
    typeof f.source === "string" && f.source.length <= 40 &&
    (f.offPlan === undefined || isOffPlan(f.offPlan))
  );
}

export function isLoggedFoods(v: unknown): boolean {
  return v === undefined || (Array.isArray(v) && v.length <= MAX_LOGGED_FOODS && v.every(isLoggedFood));
}

export function scaleLoggedFood(food: Omit<LoggedFood, "id" | "multiplier">, multiplier: number): Omit<LoggedFood, "id"> {
  return {
    ...food,
    multiplier,
    calories: food.calories * multiplier,
    proteinG: food.proteinG * multiplier,
    carbs: food.carbs * multiplier,
    fat: food.fat * multiplier,
    fiber: food.fiber * multiplier,
  };
}

export function sumLoggedFoods(foods: readonly LoggedFood[] | undefined) {
  return (foods ?? []).reduce(
    (sum, food) => ({
      calories: sum.calories + food.calories,
      proteinG: sum.proteinG + food.proteinG,
      carbs: sum.carbs + food.carbs,
      fat: sum.fat + food.fat,
      fiber: sum.fiber + food.fiber,
    }),
    { calories: 0, proteinG: 0, carbs: 0, fat: 0, fiber: 0 },
  );
}
