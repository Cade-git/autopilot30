import type { Aisle, Ingredient, Meal, MealSlot, MealTag } from "../types";

const item = (name: string, qty: number, unit: string, aisle: Aisle = "pantry_frozen"): Ingredient => ({ name, qty, unit, aisle });
const ANY_SLOT: MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];
const TAGS: MealTag[] = ["vegetarian", "microwave_only"];

/**
 * Plain plates for people whose dislikes rule out everything in the library. They fit every slot and every diet and
 * share few ingredients, so one of them is nearly always left. Never offered in the Meals screen or as a swap.
 */
export const STAPLES: Meal[] = [
  {
    id: "staple-rice-beans", name: "Rice & Black Beans", slot: "lunch", alsoFits: ANY_SLOT, prepMinutes: 5, calories: 415, proteinG: 15, carbs: 75, fat: 6, fiber: 12, emoji: "🍚", tags: TAGS,
    ingredients: [item("Microwave rice cup", 1, "cup"), item("Black beans", 0.75, "cup"), item("Olive oil", 1, "tsp")],
    steps: ["Heat the rice as the pack says.", "Rinse the beans and microwave them for 60 seconds.", "Mix with the olive oil and a pinch of salt."],
  },
  {
    id: "staple-lentils", name: "Warm Lentils", slot: "dinner", alsoFits: ANY_SLOT, prepMinutes: 4, calories: 350, proteinG: 23, carbs: 50, fat: 6, fiber: 20, emoji: "🥣", tags: TAGS,
    ingredients: [item("Cooked lentils", 1.25, "cup"), item("Olive oil", 1, "tsp"), item("Lemon juice", 1, "tbsp", "produce")],
    steps: ["Microwave the lentils for 90 seconds.", "Stir in the olive oil, lemon juice and a pinch of salt."],
  },
  {
    id: "staple-potato", name: "Baked Potato & Peas", slot: "dinner", alsoFits: ANY_SLOT, prepMinutes: 10, calories: 425, proteinG: 11, carbs: 75, fat: 9, fiber: 11, emoji: "🥔", tags: TAGS,
    ingredients: [item("Baking potato", 1, "count", "produce"), item("Frozen peas", 0.5, "cup"), item("Olive oil", 2, "tsp")],
    steps: ["Prick the potato and microwave it for 7 to 9 minutes, turning once.", "Heat the peas for 2 minutes.", "Split the potato and top with peas, olive oil and salt."],
  },
  {
    id: "staple-oatmeal", name: "Banana Oatmeal", slot: "breakfast", alsoFits: ANY_SLOT, prepMinutes: 4, calories: 340, proteinG: 9, carbs: 68, fat: 4, fiber: 9, emoji: "🌾", tags: TAGS,
    ingredients: [item("Rolled oats", 0.75, "cup"), item("Bananas", 1, "count", "produce")],
    steps: ["Cover the oats with water and microwave for 2 minutes.", "Slice the banana on top."],
  },
  {
    id: "staple-toast", name: "Peanut Butter Toast", slot: "breakfast", alsoFits: ANY_SLOT, prepMinutes: 3, calories: 355, proteinG: 15, carbs: 35, fat: 18, fiber: 6, emoji: "🍞", tags: TAGS,
    ingredients: [item("Whole-wheat bread", 2, "count"), item("Peanut butter", 2, "tbsp")],
    steps: ["Toast the bread, or leave it soft.", "Spread with the peanut butter."],
  },
  {
    id: "staple-corn", name: "Sweet Potato & Corn", slot: "dinner", alsoFits: ANY_SLOT, prepMinutes: 9, calories: 345, proteinG: 9, carbs: 66, fat: 6, fiber: 10, emoji: "🍠", tags: TAGS,
    ingredients: [item("Sweet potato", 1, "count", "produce"), item("Frozen corn", 1, "cup"), item("Olive oil", 1, "tsp")],
    steps: ["Prick the sweet potato and microwave it for 6 to 8 minutes.", "Heat the corn for 2 minutes.", "Serve together with the olive oil and a pinch of salt."],
  },
  {
    id: "staple-fruit", name: "Fruit Plate", slot: "snack", alsoFits: ANY_SLOT, prepMinutes: 3, calories: 305, proteinG: 3, carbs: 79, fat: 1, fiber: 9, emoji: "🍎", tags: TAGS,
    ingredients: [item("Apples", 1, "count", "produce"), item("Bananas", 1, "count", "produce"), item("Grapes", 1, "cup", "produce")],
    steps: ["Slice the apple and the banana.", "Serve with the grapes."],
  },
];
