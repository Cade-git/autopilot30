import type { Aisle, Ingredient, Meal } from "../types";

const make =
  (aisle: Aisle) =>
  (name: string, qty: number, unit = "count"): Ingredient => ({ name, qty, unit, aisle });
const meat = make("meat_deli");
const dairy = make("dairy_eggs");
const produce = make("produce");
const pantry = make("pantry_frozen");

/** Meal IDs that currently have a photo under /public/meals. */
export const MEAL_PHOTO_IDS: ReadonlySet<string> = new Set(
  Array.from({ length: 68 }, (_, i) => `m${String(i + 1).padStart(2, "0")}`),
);

export function mealPhotoSrc(mealId: string): string | null {
  return MEAL_PHOTO_IDS.has(mealId) ? `/meals/${mealId}.webp` : null;
}

/** Plated single units: wraps, burritos, bowls, shakes, smoothies, quesadillas, taco plates. */
const SINGLE_UNIT_IDS = new Set([
  "m01", "m04", "m05", "m06", "m07", "m08", "m09", "m12", "m14", "m18", "m25", "m28", "m29", "m31", "m32", "m33",
  "m35", "m36", "m37", "m38", "m39", "m40", "m44", "m45", "m47", "m49", "m55", "m59", "m60", "m61", "m62", "m64",
  "m65", "m67",
]);

export const MEALS: Meal[] = [
  {
    id: "m01", name: "Greek Yogurt Power Bowl", slot: "breakfast", prepMinutes: 3, calories: 330, proteinG: 28, carbs: 42, fat: 5, fiber: 5, emoji: "🥣",
    tags: ["vegetarian", "microwave_only", "no_cook", "high_protein"],
    ingredients: [dairy("Plain nonfat Greek yogurt", 1, "cup"), produce("Mixed berries", 0.5, "cup"), pantry("Granola", 0.25, "cup"), pantry("Honey", 1, "tsp")],
    steps: ["Add the yogurt to a bowl.", "Top with berries.", "Add granola and drizzle with honey.", "Eat — done in under 3 minutes."],
  },
  {
    id: "m02", name: "Protein Overnight Oats", slot: "breakfast", prepMinutes: 5, calories: 420, proteinG: 38, carbs: 43, fat: 10, fiber: 9, emoji: "🌾",
    tags: ["vegetarian", "microwave_only", "no_cook", "high_protein"],
    ingredients: [pantry("Rolled oats", 0.5, "cup"), pantry("Vanilla protein powder", 1, "scoop"), dairy("Milk", 0.75, "cup"), pantry("Chia seeds", 1, "tbsp")],
    steps: ["Add oats, protein powder, and chia to a jar.", "Pour in the milk and stir well.", "Refrigerate overnight.", "Stir and eat cold, or microwave 60 seconds."],
  },
  {
    id: "m03", name: "Microwave Egg White & Turkey Sausage Scramble", slot: "breakfast", prepMinutes: 5, calories: 310, proteinG: 44, carbs: 5, fat: 14, fiber: 1, emoji: "🍳",
    tags: ["microwave_only", "high_protein"],
    ingredients: [dairy("Liquid egg whites", 1, "cup"), meat("Pre-cooked turkey sausage links", 2), dairy("Shredded cheese", 2, "tbsp"), pantry("Salsa", 2, "tbsp")],
    steps: ["Microwave egg whites in a large mug, stirring every 45 seconds, until set.", "Heat the sausage 60–90 seconds until hot, then slice.", "Combine in a bowl.", "Top with cheese and salsa."],
  },
  {
    id: "m04", name: "Cottage Cheese & Berry Bowl", slot: "breakfast", prepMinutes: 2, calories: 222, proteinG: 24, carbs: 20, fat: 5, fiber: 3, emoji: "🫐",
    tags: ["vegetarian", "microwave_only", "no_cook", "high_protein"],
    ingredients: [dairy("Low-fat cottage cheese", 1, "cup"), produce("Mixed berries", 0.5, "cup")],
    steps: ["Add the cottage cheese to a bowl.", "Top with berries.", "Eat — done in under 3 minutes."],
  },
  {
    id: "m05", name: "Egg & Cheese Breakfast Wrap", slot: "breakfast", prepMinutes: 7, calories: 390, proteinG: 30, carbs: 35, fat: 25, fiber: 29, emoji: "🌯",
    tags: ["vegetarian", "high_protein"],
    ingredients: [dairy("Eggs", 2), pantry("High-protein tortilla", 1), dairy("Shredded cheese", 4, "tbsp"), produce("Spinach", 1, "cup")],
    steps: ["Scramble the eggs with the spinach until set.", "Spoon onto the tortilla and add cheese.", "Roll tightly.", "Optional: warm for 30 seconds."],
  },
  {
    id: "m06", name: "Protein Shake & Banana", slot: "breakfast", alsoFits: ["snack"], prepMinutes: 2, calories: 330, proteinG: 33, carbs: 41, fat: 6, fiber: 4, emoji: "🍌",
    tags: ["vegetarian", "microwave_only", "no_cook", "high_protein"],
    ingredients: [pantry("Vanilla protein powder", 1, "scoop"), dairy("Milk", 1, "cup"), produce("Banana", 1)],
    steps: ["Add milk to a shaker or blender.", "Add protein powder.", "Shake or blend until smooth.", "Enjoy with the banana."],
  },
  {
    id: "m07", name: "Rotisserie Chicken Rice Bowl", slot: "lunch", prepMinutes: 5, calories: 475, proteinG: 50, carbs: 57, fat: 6, fiber: 6, emoji: "🍗",
    tags: ["microwave_only", "high_protein"],
    ingredients: [meat("Rotisserie chicken", 5, "oz"), pantry("Microwave rice cup", 1), pantry("Frozen broccoli", 1, "cup"), pantry("Teriyaki sauce", 1, "tbsp")],
    steps: ["Microwave the rice and broccoli according to the package.", "Heat the chicken 60–90 seconds until hot.", "Combine in a bowl.", "Add sauce and microwave 30 seconds more."],
  },
  {
    id: "m08", name: "Tuna Salad Whole-Wheat Wrap", slot: "lunch", prepMinutes: 5, calories: 345, proteinG: 38, carbs: 23, fat: 9, fiber: 5, emoji: "🐟",
    tags: ["microwave_only", "no_cook", "high_protein"],
    ingredients: [meat("Tuna pouch (5 oz)", 1, "pouch"), pantry("Light mayo", 1, "tbsp"), pantry("Whole-wheat tortilla", 1), produce("Celery", 0.25, "cup")],
    steps: ["Mix the tuna, mayo, and chopped celery.", "Spoon it onto the tortilla.", "Roll tightly."],
  },
  {
    id: "m09", name: "Microwave Chicken Quesadilla", slot: "lunch", prepMinutes: 6, calories: 470, proteinG: 48, carbs: 37, fat: 26, fiber: 29, emoji: "🧀",
    tags: ["microwave_only", "high_protein"],
    ingredients: [pantry("High-protein tortilla", 1), meat("Canned chicken", 4, "oz"), dairy("Shredded Mexican cheese", 1 / 3, "cup"), pantry("Salsa", 2, "tbsp")],
    steps: ["Drain the chicken and spread it over half the tortilla.", "Add the cheese and fold.", "Microwave 60–90 seconds until hot and melted.", "Slice and dip in salsa."],
  },
  {
    id: "m10", name: "Chickpea & Feta Power Salad", slot: "lunch", prepMinutes: 6, calories: 667, proteinG: 28, carbs: 70, fat: 32, fiber: 20, emoji: "🥗",
    tags: ["vegetarian", "microwave_only", "no_cook"],
    ingredients: [pantry("Chickpeas", 1, "can"), dairy("Feta", 1 / 3, "cup"), produce("Cucumber", 0.5), produce("Cherry tomatoes", 0.5, "cup"), produce("Bagged salad", 2, "cup"), pantry("Greek dressing", 2, "tbsp")],
    steps: ["Drain and rinse the chickpeas.", "Chop the cucumber and halve the tomatoes.", "Toss everything over the salad.", "Top with feta and dressing."],
  },
  {
    id: "m11", name: "Turkey & Cheese Roll-Up Box", slot: "lunch", alsoFits: ["dinner"], prepMinutes: 4, calories: 556, proteinG: 41, carbs: 48, fat: 22, fiber: 9, emoji: "🦃",
    tags: ["microwave_only", "no_cook", "high_protein"],
    ingredients: [meat("Deli turkey breast", 5, "oz"), dairy("String cheese", 2), produce("Baby carrots", 1, "cup"), pantry("Whole-grain crackers", 10)],
    steps: ["Wrap the turkey around the string cheese.", "Slice into bite-size rolls.", "Pack with the carrots and crackers."],
  },
  {
    id: "m12", name: "Microwave Black Bean Burrito Bowl", slot: "lunch", alsoFits: ["dinner"], prepMinutes: 6, calories: 539, proteinG: 26, carbs: 84, fat: 11, fiber: 15, emoji: "🫘",
    tags: ["vegetarian", "microwave_only", "high_protein"],
    ingredients: [pantry("Black beans", 0.75, "cup"), pantry("Microwave rice cup", 1), dairy("Shredded cheese", 4, "tbsp"), dairy("Plain nonfat Greek yogurt", 0.125, "cup"), pantry("Salsa", 4, "tbsp")],
    steps: ["Microwave the rice according to the package.", "Rinse the beans and heat 60–90 seconds until hot.", "Combine in a bowl and top with cheese and salsa.", "Finish with the yogurt as sour cream."],
  },
  {
    id: "m13", name: "Air-Fryer Chicken Tenders & Veggies", slot: "dinner", prepMinutes: 10, calories: 480, proteinG: 26, carbs: 45, fat: 20, fiber: 11, emoji: "🍽️",
    tags: ["high_protein"],
    ingredients: [meat("Frozen breaded chicken tenders", 5, "oz"), pantry("Frozen steam-in-bag vegetables", 1, "bag")],
    steps: ["Preheat the air fryer or oven.", "Cook the tenders for the package time, until hot throughout.", "Steam the vegetables in the bag.", "Season to taste, plate, and eat."],
  },
  {
    id: "m14", name: "Microwave Teriyaki Chicken Bowl", slot: "dinner", prepMinutes: 6, calories: 461, proteinG: 42, carbs: 63, fat: 4, fiber: 4, emoji: "🍱",
    tags: ["microwave_only", "high_protein"],
    ingredients: [meat("Frozen grilled chicken strips", 5, "oz"), pantry("Microwave rice cup", 1), pantry("Frozen stir-fry vegetables", 1, "cup"), pantry("Teriyaki sauce", 2, "tbsp")],
    steps: ["Microwave the rice and vegetables according to the package.", "Heat the chicken for the package time until hot.", "Combine in a bowl.", "Add sauce and microwave 30 seconds more."],
  },
  {
    id: "m15", name: "Salmon Rice & Green Beans", slot: "dinner", prepMinutes: 8, calories: 540, proteinG: 38, carbs: 53, fat: 18, fiber: 5, emoji: "🍣",
    tags: ["microwave_only", "high_protein"],
    ingredients: [meat("Salmon fillet or pouch", 5, "oz"), pantry("Microwave rice cup", 1), pantry("Frozen green beans", 1, "cup")],
    steps: ["Microwave the rice and green beans according to the package.", "Cook the salmon covered until it flakes easily (a pouch just needs warming).", "Combine in a bowl.", "Season to taste."],
  },
  {
    id: "m16", name: "Turkey Meatballs & Marinara Pasta", slot: "dinner", prepMinutes: 10, calories: 409, proteinG: 28, carbs: 55, fat: 10, fiber: 9, emoji: "🍝",
    tags: ["microwave_only", "high_protein"],
    ingredients: [meat("Frozen turkey meatballs", 6), pantry("Protein or whole-wheat pasta", 2, "oz"), pantry("Marinara sauce", 0.5, "cup")],
    steps: ["Cover the pasta with water and microwave for the package time, then drain.", "Heat the meatballs for the package time until hot.", "Combine with the marinara.", "Microwave 30–60 seconds more."],
  },
  {
    id: "m17", name: "Veggie Egg Fried Rice", slot: "dinner", prepMinutes: 9, calories: 450, proteinG: 35, carbs: 59, fat: 11, fiber: 4, emoji: "🍚",
    tags: ["vegetarian", "microwave_only", "high_protein"],
    ingredients: [pantry("Microwave rice cup", 1), dairy("Eggs", 2), dairy("Liquid egg whites", 0.5, "cup"), pantry("Frozen peas & carrots", 0.75, "cup"), pantry("Soy sauce", 1, "tbsp")],
    steps: ["Microwave the rice and vegetables according to the package.", "Whisk eggs and egg whites; microwave, stirring every 45 seconds, until set.", "Break up the eggs and mix everything together.", "Add soy sauce and microwave 30 seconds more."],
  },
  {
    id: "m18", name: "Shrimp Corn Tacos", slot: "dinner", prepMinutes: 8, calories: 420, proteinG: 50, carbs: 47, fat: 3, fiber: 8, emoji: "🌮",
    tags: ["high_protein"],
    ingredients: [meat("Frozen cooked shrimp", 6, "oz"), pantry("Corn tortillas", 3), produce("Shredded cabbage slaw", 1, "cup"), produce("Lime", 0.5), dairy("Plain nonfat Greek yogurt", 0.125, "cup")],
    steps: ["Thaw the shrimp, then warm in a pan 2–3 minutes until hot.", "Warm the corn tortillas.", "Fill each tortilla with shrimp and slaw.", "Top with yogurt and a squeeze of lime."],
  },
  {
    id: "m19", name: "Sheet-Pan Chicken Sausage & Peppers", slot: "dinner", prepMinutes: 10, calories: 376, proteinG: 34, carbs: 12, fat: 23, fiber: 3, emoji: "🫑",
    tags: ["high_protein"],
    ingredients: [meat("Pre-cooked chicken sausage links", 2), produce("Bell peppers", 1, "cup"), produce("Onion", 0.5), pantry("Olive oil", 1, "tsp")],
    steps: ["Preheat the oven or air fryer.", "Slice the sausage, peppers, and onion; toss with oil.", "Cook until the sausage is hot and the peppers are tender.", "Season to taste, plate, and eat."],
  },
  {
    id: "m20", name: "Greek Yogurt Protein Cup", slot: "snack", prepMinutes: 1, calories: 89, proteinG: 16, carbs: 6, fat: 1, fiber: 0, emoji: "🥛",
    tags: ["vegetarian", "microwave_only", "no_cook"],
    ingredients: [dairy("Greek yogurt cup (5.3 oz)", 1)],
    steps: ["Grab a cup from the fridge.", "Stir.", "Eat — done in under 3 minutes."],
  },
  {
    id: "m21", name: "Protein Shake", slot: "snack", prepMinutes: 1, calories: 180, proteinG: 30, carbs: 5, fat: 3, fiber: 1, emoji: "🥤",
    tags: ["vegetarian", "microwave_only", "no_cook", "high_protein"],
    ingredients: [dairy("Ready-to-drink protein shake", 1, "bottle")],
    steps: ["Chill the shake.", "Shake well and drink.", "No bottle? Shake 1 scoop of protein powder with 1 cup of water."],
  },
  {
    id: "m22", name: "String Cheese & Turkey Jerky", slot: "snack", prepMinutes: 1, calories: 140, proteinG: 18, carbs: 7, fat: 5, fiber: 0, emoji: "🧀",
    tags: ["microwave_only", "no_cook"],
    ingredients: [dairy("String cheese", 1), meat("Turkey jerky", 1, "oz")],
    steps: ["Unwrap the string cheese.", "Portion out the jerky.", "Eat — done in under 3 minutes."],
  },
  {
    id: "m23", name: "Hard-Boiled Eggs & Apple", slot: "snack", prepMinutes: 2, calories: 251, proteinG: 13, carbs: 26, fat: 11, fiber: 4, emoji: "🍎",
    tags: ["vegetarian", "microwave_only", "no_cook"],
    ingredients: [dairy("Pre-peeled hard-boiled eggs", 2), produce("Apple", 1)],
    steps: ["Open the eggs and season them.", "Slice the apple.", "Eat — done in under 3 minutes."],
  },
  {
    id: "m24", name: "Cottage Cheese & Pineapple Cup", slot: "snack", prepMinutes: 2, calories: 190, proteinG: 20, carbs: 19, fat: 4, fiber: 1, emoji: "🍍",
    tags: ["vegetarian", "microwave_only", "no_cook"],
    ingredients: [dairy("Low-fat cottage cheese", 0.75, "cup"), produce("Pineapple chunks", 0.5, "cup")],
    steps: ["Add the cottage cheese to a bowl.", "Top with pineapple.", "Eat — done in under 3 minutes."],
  },
  {
    id: "m25", name: "Edamame & Egg White Rice Bowl", slot: "lunch", alsoFits: ["dinner"], prepMinutes: 7, calories: 390, proteinG: 41, carbs: 38, fat: 9, fiber: 9, emoji: "🍚",
    tags: ["vegetarian", "microwave_only", "high_protein"],
    ingredients: [pantry("Frozen shelled edamame", 1, "cup"), dairy("Liquid egg whites", 0.75, "cup"), pantry("Microwave rice cup", 0.5), pantry("Soy sauce", 1, "tbsp")],
    steps: ["Microwave the edamame and rice according to the package.", "Microwave the egg whites, stirring every 45 seconds, until set.", "Break up the eggs and mix everything together.", "Add the soy sauce."],
  },
  {
    id: "m26", name: "Cheesy Marinara Egg Bake", slot: "dinner", alsoFits: ["lunch"], prepMinutes: 9, calories: 415, proteinG: 46, carbs: 22, fat: 17, fiber: 2, emoji: "🍅",
    tags: ["vegetarian", "microwave_only", "high_protein"],
    ingredients: [dairy("Low-fat cottage cheese", 1, "cup"), dairy("Liquid egg whites", 0.5, "cup"), pantry("Marinara sauce", 0.5, "cup"), dairy("Shredded cheese", 4, "tbsp")],
    steps: ["Stir the cottage cheese and egg whites together in a microwave-safe bowl.", "Microwave 4–5 minutes, stirring once, until the eggs are set.", "Top with the marinara and cheese.", "Microwave 1 minute more, until the cheese melts."],
  },
  {
    id: "m27", name: "Tofu, Edamame & Broccoli Stir-Fry", slot: "dinner", prepMinutes: 10, calories: 355, proteinG: 34, carbs: 20, fat: 15, fiber: 12, emoji: "🥦",
    tags: ["vegetarian", "high_protein"],
    ingredients: [produce("Extra-firm tofu", 7, "oz"), pantry("Frozen shelled edamame", 0.5, "cup"), pantry("Frozen broccoli", 1, "cup"), pantry("Soy sauce", 1, "tbsp")],
    steps: ["Pat the tofu dry and cut it into cubes.", "Brown the tofu in a nonstick pan for 5 minutes.", "Add the edamame and broccoli and cook until hot.", "Stir in the soy sauce."],
  },
  {
    id: "m28", name: "Egg White, Spinach & Feta Wrap", slot: "lunch", alsoFits: ["dinner"], prepMinutes: 6, calories: 370, proteinG: 37, carbs: 25, fat: 13, fiber: 5, emoji: "🌯",
    tags: ["vegetarian", "microwave_only", "high_protein"],
    ingredients: [dairy("Liquid egg whites", 1, "cup"), dairy("Feta", 0.25, "cup"), produce("Spinach", 1, "cup"), pantry("Whole-wheat tortilla", 1)],
    steps: ["Microwave the egg whites and spinach, stirring every 45 seconds, until set.", "Drain any liquid.", "Fill the tortilla, add the feta, and roll it up."],
  },
  {
    id: "m29", name: "Cottage Cheese Egg White Scramble Bowl", slot: "breakfast", prepMinutes: 5, calories: 235, proteinG: 40, carbs: 11, fat: 3, fiber: 1, emoji: "🍳",
    tags: ["vegetarian", "microwave_only", "high_protein"],
    ingredients: [dairy("Liquid egg whites", 1, "cup"), dairy("Low-fat cottage cheese", 0.5, "cup"), produce("Spinach", 1, "cup"), pantry("Salsa", 2, "tbsp")],
    steps: ["Microwave the egg whites and spinach, stirring every 45 seconds, until set.", "Stir in the cottage cheese.", "Microwave 30 seconds more.", "Top with salsa."],
  },
  {
    id: "m30", name: "Peanut Butter Banana Protein Toast", slot: "breakfast", prepMinutes: 4, calories: 365, proteinG: 22, carbs: 51, fat: 10, fiber: 6, emoji: "🥜",
    tags: ["vegetarian", "microwave_only", "no_cook", "high_protein"],
    ingredients: [pantry("Whole-wheat bread", 1), pantry("Peanut butter", 1, "tbsp"), produce("Banana", 1), dairy("Plain nonfat Greek yogurt", 0.5, "cup")],
    steps: ["Toast the bread if you like.", "Spread the peanut butter on the slice.", "Top with banana slices.", "Serve with the Greek yogurt on the side."],
  },
  {
    id: "m31", name: "Turkey Sausage Breakfast Burrito", slot: "breakfast", prepMinutes: 6, calories: 401, proteinG: 44, carbs: 37, fat: 15, fiber: 29, emoji: "🌯",
    tags: ["microwave_only", "high_protein"],
    ingredients: [pantry("High-protein tortilla", 1), meat("Pre-cooked turkey sausage links", 2), dairy("Liquid egg whites", 0.75, "cup"), pantry("Salsa", 2, "tbsp")],
    steps: ["Microwave the egg whites, stirring every 45 seconds, until set.", "Heat the sausage 60–90 seconds, then slice.", "Fill the tortilla with eggs, sausage, and salsa.", "Roll tightly and warm 30 seconds."],
  },
  {
    id: "m32", name: "Berry Almond Protein Smoothie", slot: "breakfast", alsoFits: ["snack"], prepMinutes: 3, calories: 395, proteinG: 37, carbs: 36, fat: 13, fiber: 9, emoji: "🥤",
    tags: ["vegetarian", "microwave_only", "no_cook", "high_protein"],
    ingredients: [pantry("Vanilla protein powder", 1, "scoop"), dairy("Milk", 1, "cup"), produce("Mixed berries", 1, "cup"), pantry("Almonds", 0.5, "oz")],
    steps: ["Add milk, protein powder, and berries to a blender.", "Blend until smooth.", "Pour into a glass.", "Eat the almonds on the side."],
  },
  {
    id: "m33", name: "Smoky Black Bean Breakfast Bowl", slot: "breakfast", prepMinutes: 6, calories: 405, proteinG: 27, carbs: 42, fat: 16, fiber: 17, emoji: "🫘",
    tags: ["vegetarian", "microwave_only", "high_protein"],
    ingredients: [pantry("Black beans", 0.75, "cup"), dairy("Eggs", 2), pantry("Salsa", 4, "tbsp"), produce("Avocado", 0.25)],
    steps: ["Rinse the beans and microwave 60–90 seconds until hot.", "Scramble the eggs in the microwave, stirring every 45 seconds, until set.", "Combine in a bowl and top with salsa.", "Finish with sliced avocado."],
  },
  {
    id: "m34", name: "Chicken Sausage, Egg & Spinach Plate", slot: "breakfast", prepMinutes: 9, calories: 336, proteinG: 28, carbs: 3, fat: 23, fiber: 1, emoji: "🍳",
    tags: ["high_protein"],
    ingredients: [meat("Pre-cooked chicken sausage links", 1), dairy("Eggs", 2), produce("Spinach", 1, "cup"), pantry("Olive oil", 1, "tsp")],
    steps: ["Slice the chicken sausage.", "Warm the oil in a nonstick pan and brown the sausage 2–3 minutes.", "Add the spinach and eggs and scramble until set.", "Season to taste and plate."],
  },
  {
    id: "m35", name: "Greek Yogurt Peanut Butter Crunch Bowl", slot: "breakfast", alsoFits: ["snack"], prepMinutes: 2, calories: 351, proteinG: 31, carbs: 35, fat: 11, fiber: 3, emoji: "🥣",
    tags: ["vegetarian", "microwave_only", "no_cook", "high_protein"],
    ingredients: [dairy("Plain nonfat Greek yogurt", 1, "cup"), pantry("Peanut butter", 1, "tbsp"), produce("Banana", 0.5), pantry("Granola", 0.125, "cup")],
    steps: ["Add the yogurt to a bowl.", "Swirl in the peanut butter.", "Top with banana slices and granola.", "Eat — done in under 3 minutes."],
  },
  {
    id: "m36", name: "Chicken Hummus Veggie Wrap", slot: "lunch", prepMinutes: 5, calories: 460, proteinG: 47, carbs: 43, fat: 18, fiber: 31, emoji: "🌯",
    tags: ["microwave_only", "no_cook", "high_protein"],
    ingredients: [pantry("High-protein tortilla", 1), meat("Rotisserie chicken", 4, "oz"), pantry("Hummus", 3, "tbsp"), produce("Spinach", 1, "cup"), produce("Cucumber", 0.25)],
    steps: ["Spread the hummus over the tortilla.", "Add the chicken, spinach, and sliced cucumber.", "Roll tightly and slice in half."],
  },
  {
    id: "m37", name: "Tuna White Bean Salad Bowl", slot: "lunch", alsoFits: ["dinner"], prepMinutes: 5, calories: 410, proteinG: 47, carbs: 34, fat: 10, fiber: 11, emoji: "🐟",
    tags: ["microwave_only", "no_cook", "high_protein"],
    ingredients: [meat("Tuna pouch (5 oz)", 1, "pouch"), pantry("Chickpeas", 0.5, "can"), produce("Bagged salad", 2, "cup"), produce("Cherry tomatoes", 0.5, "cup"), pantry("Olive oil", 1, "tsp")],
    steps: ["Drain and rinse half the can of chickpeas.", "Pile the salad and tomatoes in a bowl.", "Top with tuna and chickpeas.", "Drizzle with olive oil and season."],
  },
  {
    id: "m38", name: "BBQ Chicken Sweet Potato Bowl", slot: "lunch", alsoFits: ["dinner"], prepMinutes: 7, calories: 332, proteinG: 35, carbs: 39, fat: 5, fiber: 5, emoji: "🍠",
    tags: ["microwave_only", "high_protein"],
    ingredients: [pantry("Sweet potato", 1), meat("Rotisserie chicken", 4, "oz"), pantry("Barbecue sauce", 2, "tbsp"), produce("Spinach", 1, "cup")],
    steps: ["Pierce the sweet potato and microwave 5–6 minutes, until soft.", "Split it open and fluff with a fork.", "Top with spinach and chicken.", "Drizzle with barbecue sauce."],
  },
  {
    id: "m39", name: "Buffalo Chicken Rice Bowl", slot: "lunch", alsoFits: ["dinner"], prepMinutes: 6, calories: 404, proteinG: 39, carbs: 49, fat: 6, fiber: 2, emoji: "🍗",
    tags: ["microwave_only", "high_protein"],
    ingredients: [meat("Frozen grilled chicken strips", 5, "oz"), pantry("Microwave rice cup", 1), pantry("Buffalo sauce", 2, "tbsp"), produce("Celery", 0.5, "cup"), pantry("Ranch dressing", 1, "tbsp")],
    steps: ["Microwave the rice and chicken according to the package.", "Toss the chicken with buffalo sauce.", "Combine in a bowl with the chopped celery.", "Drizzle with ranch."],
  },
  {
    id: "m40", name: "Tofu Peanut Rice Bowl", slot: "lunch", alsoFits: ["dinner"], prepMinutes: 9, calories: 516, proteinG: 29, carbs: 63, fat: 18, fiber: 7, emoji: "🥜",
    tags: ["vegetarian", "high_protein"],
    ingredients: [produce("Extra-firm tofu", 6, "oz"), pantry("Microwave rice cup", 1), pantry("Frozen stir-fry vegetables", 1, "cup"), pantry("Peanut butter", 1, "tbsp"), pantry("Soy sauce", 1, "tbsp")],
    steps: ["Microwave the rice and vegetables according to the package.", "Cube the tofu and brown it in a nonstick pan for 5 minutes.", "Stir the peanut butter and soy sauce with 1 tbsp water.", "Combine everything and drizzle with the sauce."],
  },
  {
    id: "m41", name: "Cottage Cheese Chicken Salad Plate", slot: "lunch", prepMinutes: 5, calories: 486, proteinG: 45, carbs: 38, fat: 17, fiber: 6, emoji: "🥗",
    tags: ["microwave_only", "no_cook", "high_protein"],
    ingredients: [meat("Canned chicken", 4, "oz"), dairy("Low-fat cottage cheese", 0.5, "cup"), produce("Celery", 0.25, "cup"), pantry("Whole-grain crackers", 8), produce("Baby carrots", 0.5, "cup")],
    steps: ["Drain the chicken and mix it with the cottage cheese and chopped celery.", "Season to taste.", "Serve with the crackers and baby carrots."],
  },
  {
    id: "m42", name: "Egg & Avocado Protein Toast", slot: "lunch", alsoFits: ["breakfast"], prepMinutes: 6, calories: 460, proteinG: 24, carbs: 41, fat: 23, fiber: 10, emoji: "🥑",
    tags: ["vegetarian", "high_protein"],
    ingredients: [pantry("Whole-wheat bread", 2), dairy("Eggs", 2), produce("Avocado", 0.5), produce("Cherry tomatoes", 0.5, "cup")],
    steps: ["Toast the bread.", "Fry or microwave the eggs until set.", "Mash the avocado onto the toast.", "Top with the eggs and halved tomatoes."],
  },
  {
    id: "m43", name: "Honey Garlic Salmon & Broccoli", slot: "dinner", prepMinutes: 10, calories: 416, proteinG: 41, carbs: 27, fat: 18, fiber: 8, emoji: "🍣",
    tags: ["high_protein"],
    ingredients: [meat("Salmon fillet or pouch", 5, "oz"), pantry("Frozen broccoli", 1.5, "cup"), pantry("Honey", 2, "tsp"), pantry("Soy sauce", 1, "tbsp")],
    steps: ["Stir the honey and soy sauce together.", "Brush it over the salmon.", "Air-fry or bake at 400°F for 7–9 minutes, until the salmon flakes.", "Steam the broccoli and serve alongside."],
  },
  {
    id: "m44", name: "Turkey Taco Rice Bowl", slot: "dinner", alsoFits: ["lunch"], prepMinutes: 10, calories: 568, proteinG: 38, carbs: 71, fat: 15, fiber: 11, emoji: "🌮",
    tags: ["high_protein"],
    ingredients: [meat("Lean ground turkey (93%)", 4, "oz"), pantry("Microwave rice cup", 1), pantry("Black beans", 0.5, "cup"), pantry("Salsa", 4, "tbsp"), dairy("Shredded Mexican cheese", 0.125, "cup")],
    steps: ["Brown the turkey in a nonstick pan for 5–6 minutes.", "Microwave the rice and beans until hot.", "Combine in a bowl.", "Top with salsa and cheese."],
  },
  {
    id: "m45", name: "Air-Fryer Chicken Fajita Bowl", slot: "dinner", prepMinutes: 10, calories: 480, proteinG: 39, carbs: 60, fat: 8, fiber: 5, emoji: "🫑",
    tags: ["high_protein"],
    ingredients: [meat("Chicken breast", 5, "oz"), produce("Bell peppers", 1, "cup"), produce("Onion", 0.5), pantry("Olive oil", 1, "tsp"), pantry("Fajita seasoning", 1, "tbsp"), pantry("Salsa", 4, "tbsp"), pantry("Microwave rice cup", 1)],
    steps: ["Slice the chicken, peppers, and onion; toss with oil and fajita seasoning.", "Air-fry at 400°F for 8–10 minutes, until the chicken is cooked through.", "Microwave the rice according to the package and serve in a bowl with the chicken and salsa."],
  },
  {
    id: "m46", name: "Shrimp Fried Rice", slot: "dinner", prepMinutes: 8, calories: 454, proteinG: 55, carbs: 55, fat: 2, fiber: 3, emoji: "🍤",
    tags: ["microwave_only", "high_protein"],
    ingredients: [meat("Frozen cooked shrimp", 5, "oz"), pantry("Microwave rice cup", 1), dairy("Liquid egg whites", 0.5, "cup"), pantry("Frozen peas & carrots", 0.5, "cup"), pantry("Soy sauce", 1, "tbsp")],
    steps: ["Microwave the rice and vegetables according to the package.", "Microwave the egg whites, stirring every 45 seconds, until set.", "Warm the shrimp 60–90 seconds until hot.", "Mix everything together and add the soy sauce."],
  },
  {
    id: "m47", name: "Turkey Meatball Zucchini Marinara Bowl", slot: "dinner", prepMinutes: 8, calories: 529, proteinG: 30, carbs: 69, fat: 14, fiber: 7, emoji: "🍝",
    tags: ["microwave_only", "high_protein"],
    ingredients: [meat("Frozen turkey meatballs", 6), produce("Zucchini", 1.5, "cup"), pantry("Marinara sauce", 0.75, "cup"), dairy("Shredded cheese", 2, "tbsp"), pantry("Microwave rice cup", 1)],
    steps: ["Microwave the zucchini 3–4 minutes, until tender.", "Heat the meatballs for the package time until hot.", "Combine with the marinara and top with cheese.", "Microwave the rice according to the package and add it to the bowl."],
  },
  {
    id: "m48", name: "Tofu Veggie Peanut Stir-Fry", slot: "dinner", prepMinutes: 10, calories: 368, proteinG: 28, carbs: 25, fat: 19, fiber: 9, emoji: "🥦",
    tags: ["vegetarian", "high_protein"],
    ingredients: [produce("Extra-firm tofu", 7, "oz"), pantry("Frozen stir-fry vegetables", 1.5, "cup"), pantry("Peanut butter", 1, "tbsp"), pantry("Soy sauce", 1, "tbsp")],
    steps: ["Pat the tofu dry and cut it into cubes.", "Brown the tofu in a nonstick pan for 5 minutes.", "Add the vegetables and cook until hot.", "Stir in the peanut butter, soy sauce, and 1 tbsp water."],
  },
  {
    id: "m49", name: "Chickpea Spinach Egg Curry Bowl", slot: "dinner", alsoFits: ["lunch"], prepMinutes: 8, calories: 536, proteinG: 39, carbs: 77, fat: 8, fiber: 16, emoji: "🍛",
    tags: ["vegetarian", "microwave_only", "high_protein"],
    ingredients: [pantry("Chickpeas", 0.75, "can"), dairy("Liquid egg whites", 0.75, "cup"), produce("Spinach", 2, "cup"), pantry("Marinara sauce", 0.5, "cup"), pantry("Microwave rice cup", 0.5), pantry("Curry powder", 1, "tsp")],
    steps: ["Drain and rinse the chickpeas; microwave with the marinara and spinach 2 minutes.", "Microwave the egg whites, stirring every 45 seconds, until set.", "Microwave the rice according to the package.", "Combine in a bowl and season with curry powder."],
  },
  {
    id: "m50", name: "Apple Peanut Butter Protein Plate", slot: "snack", prepMinutes: 2, calories: 224, proteinG: 11, carbs: 17, fat: 13, fiber: 3, emoji: "🍎",
    tags: ["vegetarian", "microwave_only", "no_cook"],
    ingredients: [produce("Apple", 0.5), pantry("Peanut butter", 1, "tbsp"), dairy("String cheese", 1)],
    steps: ["Slice the apple.", "Spoon the peanut butter into a small dish for dipping.", "Serve with the string cheese."],
  },
  {
    id: "m51", name: "Hummus Turkey Roll-Ups", slot: "snack", prepMinutes: 3, calories: 185, proteinG: 16, carbs: 12, fat: 9, fiber: 2, emoji: "🦃",
    tags: ["microwave_only", "no_cook"],
    ingredients: [meat("Deli turkey breast", 3, "oz"), pantry("Hummus", 2, "tbsp"), produce("Cucumber", 0.5)],
    steps: ["Spread hummus on each slice of turkey.", "Add cucumber sticks and roll up.", "Slice into bite-size pieces."],
  },
  {
    id: "m52", name: "Chocolate Protein Yogurt Pudding", slot: "snack", prepMinutes: 2, calories: 185, proteinG: 32, carbs: 12, fat: 1, fiber: 2, emoji: "🍫",
    tags: ["vegetarian", "microwave_only", "no_cook", "high_protein"],
    ingredients: [dairy("Plain nonfat Greek yogurt", 0.75, "cup"), pantry("Chocolate protein powder", 0.5, "scoop"), produce("Mixed berries", 0.25, "cup")],
    steps: ["Stir the protein powder into the yogurt until smooth.", "Spoon into a bowl.", "Top with berries."],
  },
  {
    id: "m53", name: "Edamame Sea Salt Snack Cup", slot: "snack", prepMinutes: 4, calories: 188, proteinG: 19, carbs: 14, fat: 8, fiber: 8, emoji: "🫛",
    tags: ["vegetarian", "microwave_only", "high_protein"],
    ingredients: [pantry("Frozen shelled edamame", 1, "cup"), pantry("Sea salt", 0.25, "tsp")],
    steps: ["Microwave the edamame according to the package.", "Drain and sprinkle with sea salt.", "Eat warm or cold."],
  },
  {
    id: "m54", name: "Tuna Cucumber Bites", slot: "snack", prepMinutes: 4, calories: 142, proteinG: 19, carbs: 7, fat: 4, fiber: 1, emoji: "🥒",
    tags: ["microwave_only", "no_cook", "high_protein"],
    ingredients: [meat("Tuna pouch (5 oz)", 0.5, "pouch"), pantry("Light mayo", 1, "tbsp"), produce("Cucumber", 0.5)],
    steps: ["Mix the tuna with the mayo.", "Slice the cucumber into thick rounds.", "Spoon the tuna onto each round."],
  },
  {
    id: "m55", name: "Cottage Cheese Everything Bagel Bowl", slot: "snack", prepMinutes: 2, calories: 152, proteinG: 18, carbs: 11, fat: 4, fiber: 1, emoji: "🥯",
    tags: ["vegetarian", "microwave_only", "no_cook"],
    ingredients: [dairy("Low-fat cottage cheese", 0.75, "cup"), produce("Cherry tomatoes", 0.5, "cup"), pantry("Everything bagel seasoning", 1, "tsp")],
    steps: ["Add the cottage cheese to a bowl.", "Top with halved cherry tomatoes.", "Sprinkle with everything bagel seasoning."],
  },
  {
    id: "m56", name: "Jerky Almond Trail Mix Cup", slot: "snack", prepMinutes: 1, calories: 142, proteinG: 14, carbs: 9, fat: 7, fiber: 2, emoji: "🥜",
    tags: ["microwave_only", "no_cook"],
    ingredients: [meat("Turkey jerky", 1, "oz"), pantry("Almonds", 0.5, "oz")],
    steps: ["Portion the jerky into a cup or bag.", "Add the almonds.", "Eat — done in under 3 minutes."],
  },
  {
    id: "m57", name: "Banana Cinnamon Protein Oats", slot: "breakfast", prepMinutes: 4, calories: 368, proteinG: 32, carbs: 48, fat: 6, fiber: 7, emoji: "🥣",
    tags: ["vegetarian", "microwave_only", "high_protein"],
    ingredients: [pantry("Rolled oats", 0.5, "cup"), pantry("Vanilla protein powder", 1, "scoop"), produce("Banana", 1), pantry("Cinnamon", 0.5, "tsp")],
    steps: ["Stir oats, protein powder, and cinnamon with 0.75 cup water.", "Microwave 90 seconds, then stir.", "Slice the banana on top.", "Eat warm."],
  },
  {
    id: "m58", name: "Smoked Salmon Cucumber Plate", slot: "breakfast", alsoFits: ["lunch"], prepMinutes: 4, calories: 286, proteinG: 28, carbs: 8, fat: 16, fiber: 2, emoji: "🐟",
    tags: ["microwave_only", "no_cook", "high_protein"],
    ingredients: [meat("Smoked salmon", 3, "oz"), produce("Cucumber", 1), produce("Cherry tomatoes", 0.5, "cup"), pantry("Olive oil", 1, "tsp")],
    steps: ["Slice the cucumber and halve the tomatoes.", "Plate the smoked salmon beside the vegetables.", "Drizzle with olive oil.", "Eat — done in under 5 minutes."],
  },
  {
    id: "m59", name: "Tofu Scramble Breakfast Bowl", slot: "breakfast", prepMinutes: 8, calories: 342, proteinG: 29, carbs: 18, fat: 17, fiber: 5, emoji: "🍳",
    tags: ["vegetarian", "high_protein"],
    ingredients: [produce("Extra-firm tofu", 6, "oz"), produce("Spinach", 1, "cup"), produce("Cherry tomatoes", 0.5, "cup"), pantry("Olive oil", 1, "tsp"), pantry("Turmeric", 0.25, "tsp")],
    steps: ["Crumble the tofu into a nonstick pan with oil and turmeric.", "Cook 4–5 minutes until hot.", "Add spinach and tomatoes and cook until wilted.", "Season and serve in a bowl."],
  },
  {
    id: "m60", name: "Chicken Avocado Lettuce Bowl", slot: "lunch", prepMinutes: 5, calories: 412, proteinG: 42, carbs: 14, fat: 21, fiber: 7, emoji: "🥗",
    tags: ["microwave_only", "no_cook", "high_protein"],
    ingredients: [meat("Rotisserie chicken", 5, "oz"), produce("Bagged salad", 2, "cup"), produce("Avocado", 0.5), produce("Cherry tomatoes", 0.5, "cup"), pantry("Olive oil", 1, "tsp")],
    steps: ["Pile the salad and tomatoes in a bowl.", "Add sliced chicken and avocado.", "Drizzle with olive oil.", "Season and eat."],
  },
  {
    id: "m61", name: "Lean Beef Rice Power Bowl", slot: "lunch", alsoFits: ["dinner"], prepMinutes: 9, calories: 498, proteinG: 41, carbs: 52, fat: 14, fiber: 4, emoji: "🥩",
    tags: ["high_protein"],
    ingredients: [meat("Lean ground beef (93%)", 4, "oz"), pantry("Microwave rice cup", 1), pantry("Frozen broccoli", 1, "cup"), pantry("Soy sauce", 1, "tbsp")],
    steps: ["Brown the beef in a nonstick pan for 5–6 minutes.", "Microwave the rice and broccoli according to the package.", "Combine in a bowl.", "Add soy sauce and serve."],
  },
  {
    id: "m62", name: "Hummus Chickpea Veggie Wrap", slot: "lunch", prepMinutes: 5, calories: 438, proteinG: 22, carbs: 58, fat: 14, fiber: 12, emoji: "🌯",
    tags: ["vegetarian", "microwave_only", "no_cook", "high_protein"],
    ingredients: [pantry("High-protein tortilla", 1), pantry("Hummus", 3, "tbsp"), pantry("Chickpeas", 0.5, "can"), produce("Spinach", 1, "cup"), produce("Cucumber", 0.25)],
    steps: ["Drain and rinse the chickpeas.", "Spread hummus over the tortilla.", "Add chickpeas, spinach, and cucumber.", "Roll tightly and slice in half."],
  },
  {
    id: "m63", name: "Lemon Herb Chicken & Potatoes", slot: "dinner", prepMinutes: 10, calories: 456, proteinG: 44, carbs: 42, fat: 11, fiber: 5, emoji: "🍋",
    tags: ["high_protein"],
    ingredients: [meat("Chicken breast", 5, "oz"), pantry("Baby potatoes", 1.5, "cup"), pantry("Frozen green beans", 1, "cup"), pantry("Olive oil", 1, "tsp"), produce("Lemon", 0.5)],
    steps: ["Toss chicken, potatoes, and green beans with oil.", "Air-fry or bake at 400°F until the chicken is cooked through.", "Squeeze lemon over the plate.", "Season and eat."],
  },
  {
    id: "m64", name: "Garlic Cod Rice Bowl", slot: "dinner", prepMinutes: 9, calories: 428, proteinG: 40, carbs: 50, fat: 7, fiber: 4, emoji: "🐠",
    tags: ["high_protein"],
    ingredients: [meat("Cod fillet", 5, "oz"), pantry("Microwave rice cup", 1), pantry("Frozen broccoli", 1, "cup"), pantry("Olive oil", 1, "tsp"), pantry("Garlic powder", 0.5, "tsp")],
    steps: ["Season the cod with garlic powder and oil.", "Bake or air-fry until the fish flakes.", "Microwave the rice and broccoli according to the package.", "Serve the cod over the rice and broccoli."],
  },
  {
    id: "m65", name: "Black Bean Sweet Potato Bowl", slot: "dinner", alsoFits: ["lunch"], prepMinutes: 8, calories: 446, proteinG: 21, carbs: 78, fat: 6, fiber: 16, emoji: "🍠",
    tags: ["vegetarian", "microwave_only", "high_protein"],
    ingredients: [pantry("Sweet potato", 1), pantry("Black beans", 0.75, "cup"), produce("Spinach", 1, "cup"), pantry("Salsa", 4, "tbsp")],
    steps: ["Pierce the sweet potato and microwave 5–6 minutes, until soft.", "Rinse the beans and heat 60–90 seconds.", "Split the potato and add spinach, beans, and salsa.", "Season and eat."],
  },
  {
    id: "m66", name: "Turkey Stick Apple Plate", slot: "snack", prepMinutes: 2, calories: 198, proteinG: 16, carbs: 22, fat: 6, fiber: 3, emoji: "🍎",
    tags: ["microwave_only", "no_cook"],
    ingredients: [meat("Turkey jerky", 1, "oz"), produce("Apple", 1), dairy("String cheese", 1)],
    steps: ["Slice the apple.", "Plate with the turkey and string cheese.", "Eat — done in under 3 minutes."],
  },
  {
    id: "m67", name: "Chocolate Banana Protein Smoothie", slot: "snack", alsoFits: ["breakfast"], prepMinutes: 3, calories: 312, proteinG: 31, carbs: 38, fat: 5, fiber: 4, emoji: "🍫",
    tags: ["vegetarian", "microwave_only", "no_cook", "high_protein"],
    ingredients: [pantry("Chocolate protein powder", 1, "scoop"), dairy("Milk", 1, "cup"), produce("Banana", 1)],
    steps: ["Add milk, protein powder, and banana to a blender.", "Blend until smooth.", "Pour into a glass.", "Drink right away."],
  },
  {
    id: "m68", name: "Rice Cake Peanut Butter Crunch", slot: "snack", prepMinutes: 2, calories: 214, proteinG: 9, carbs: 24, fat: 10, fiber: 2, emoji: "🍘",
    tags: ["vegetarian", "microwave_only", "no_cook"],
    ingredients: [pantry("Rice cakes", 2), pantry("Peanut butter", 1, "tbsp"), produce("Banana", 0.5)],
    steps: ["Spread peanut butter on the rice cakes.", "Top with banana slices.", "Eat — done in under 3 minutes."],
  },
];

for (const meal of MEALS) {
  if (SINGLE_UNIT_IDS.has(meal.id)) meal.singleUnit = true;
}
