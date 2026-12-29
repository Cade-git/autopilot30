import { FAST_FOOD } from "@/lib/data/fastFood";
import { getMeal } from "@/lib/plan";

/**
 * Real meals and a real order from the app, shown on the landing page.
 * This is the only file to touch when the meal library changes.
 */
const pick = (id: string) => {
  const meal = getMeal(id);
  return { id, name: meal.name, minutes: meal.prepMinutes, photo: `/meals/${id}.webp`, ingredients: meal.ingredients };
};

export const SAMPLE_DAY = [
  { slot: "Breakfast", ...pick("m05"), eaten: true },
  { slot: "Lunch", ...pick("m61"), eaten: true },
  { slot: "Snack", ...pick("m50"), eaten: false },
  { slot: "Dinner", ...pick("m63"), eaten: false },
];

export const GALLERY = ["m18", "m16", "m31", "m15", "m44", "m42"].map(pick);

export const SAMPLE_LIST = [...SAMPLE_DAY[3].ingredients.slice(0, 3), ...SAMPLE_DAY[0].ingredients.slice(0, 2)].map((i) => i.name);

const order = FAST_FOOD.find((f) => f.chain === "Chipotle") ?? FAST_FOOD[0];
export const SAMPLE_ORDER = { chain: order.chain, order: order.order };
