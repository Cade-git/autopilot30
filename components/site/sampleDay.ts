import seed from "@/lib/server/librarySeed.json";

/**
 * Real meals and a real order from the app, shown on the landing page. Only server components may import this: it reads
 * the whole library. This is the only file to touch when the meal library changes.
 *
 * New meals have no photos of their own yet, so each one is paired by hand with a photo that shows that dish.
 */
const pick = (id: string, photo: string, alt?: string) => {
  const meal = seed.meals.find((m) => m.id === id);
  if (!meal) throw new Error(`The landing page shows a meal that is no longer in the library: ${id}`);
  return { id, name: meal.name, alt: alt ?? meal.name, minutes: meal.prepMinutes, photo: `/meals/${photo}.webp`, ingredients: meal.ingredients };
};

export const SAMPLE_DAY = [
  { slot: "Breakfast", ...pick("el198", "m01"), eaten: true }, // Greek Yogurt Parfait
  { slot: "Lunch", ...pick("el087", "m07"), eaten: true }, // Chicken Teriyaki Bowls
  { slot: "Snack", ...pick("el211", "m54"), eaten: false }, // Tuna Salad Cucumber Bites
  { slot: "Dinner", ...pick("el003", "m61"), eaten: false }, // Ground Beef and Broccoli Skillet
];

export const GALLERY = [
  pick("el129", "m18"), // Shrimp Tacos
  pick("el014", "m16"), // Spaghetti and Meatballs
  pick("el160", "m17"), // Egg Fried Rice with Vegetables
  pick("el138", "m15", "Pan-seared salmon fillet with white rice and green beans"), // Pan-Seared Salmon
  pick("el154", "m12"), // Black Bean and Rice Bowls
  pick("el187", "m57"), // Peanut Butter Banana Oatmeal
];

export const SAMPLE_LIST = [...SAMPLE_DAY[3].ingredients.slice(0, 3), ...SAMPLE_DAY[0].ingredients.slice(0, 2)].map((i) => i.name);

const order = seed.fastFood.find((f) => f.id === "ff-chipotle-chicken-bowl") ?? seed.fastFood[0];
export const SAMPLE_ORDER = { chain: order.chain, order: `${order.order}. ${order.tip}.` };
