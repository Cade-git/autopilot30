import type { Aisle, Ingredient, Meal } from "../types";

const make =
  (aisle: Aisle) =>
  (name: string, qty: number, unit = "count"): Ingredient => ({ name, qty, unit, aisle });
const meat = make("meat_deli");
const dairy = make("dairy_eggs");
const produce = make("produce");
const pantry = make("pantry_frozen");

export const MEALS: Meal[] = [
  {
    id: "m01", name: "Greek Yogurt Power Bowl", slot: "breakfast", prepMinutes: 3, calories: 330, proteinG: 35, emoji: "🥣",
    tags: ["vegetarian", "microwave_only", "no_cook", "high_protein"],
    ingredients: [dairy("Plain nonfat Greek yogurt", 1, "cup"), produce("Mixed berries", 0.5, "cup"), pantry("Granola", 0.25, "cup"), pantry("Honey", 1, "tsp")],
    steps: ["Add the yogurt to a bowl.", "Top with berries.", "Add granola and drizzle with honey.", "Eat — done in under 3 minutes."],
  },
  {
    id: "m02", name: "Protein Overnight Oats", slot: "breakfast", prepMinutes: 5, calories: 420, proteinG: 32, emoji: "🌾",
    tags: ["vegetarian", "microwave_only", "no_cook", "high_protein"],
    ingredients: [pantry("Rolled oats", 0.5, "cup"), pantry("Vanilla protein powder", 1, "scoop"), dairy("Milk", 0.75, "cup"), pantry("Chia seeds", 1, "tbsp")],
    steps: ["Add oats, protein powder, and chia to a jar.", "Pour in the milk and stir well.", "Refrigerate overnight.", "Stir and eat cold, or microwave 60 seconds."],
  },
  {
    id: "m03", name: "Microwave Egg White & Turkey Sausage Scramble", slot: "breakfast", prepMinutes: 5, calories: 310, proteinG: 34, emoji: "🍳",
    tags: ["microwave_only", "high_protein"],
    ingredients: [dairy("Liquid egg whites", 1, "cup"), meat("Pre-cooked turkey sausage links", 2), dairy("Shredded cheese", 2, "tbsp"), pantry("Salsa", 2, "tbsp")],
    steps: ["Microwave egg whites in a large mug, stirring every 45 seconds, until set.", "Heat the sausage 60–90 seconds until hot, then slice.", "Combine in a bowl.", "Top with cheese and salsa."],
  },
  {
    id: "m04", name: "Cottage Cheese & Berry Bowl", slot: "breakfast", prepMinutes: 2, calories: 280, proteinG: 28, emoji: "🫐",
    tags: ["vegetarian", "microwave_only", "no_cook", "high_protein"],
    ingredients: [dairy("Low-fat cottage cheese", 1, "cup"), produce("Mixed berries", 0.5, "cup")],
    steps: ["Add the cottage cheese to a bowl.", "Top with berries (or pineapple).", "Eat — done in under 3 minutes."],
  },
  {
    id: "m05", name: "Egg & Cheese Breakfast Wrap", slot: "breakfast", prepMinutes: 7, calories: 390, proteinG: 30, emoji: "🌯",
    tags: ["vegetarian", "high_protein"],
    ingredients: [dairy("Eggs", 2), pantry("High-protein tortilla", 1), dairy("Shredded cheese", 0.25, "cup"), produce("Spinach", 1, "cup")],
    steps: ["Scramble the eggs with the spinach until set.", "Spoon onto the tortilla and add cheese.", "Roll tightly.", "Optional: warm for 30 seconds."],
  },
  {
    id: "m06", name: "Protein Shake & Banana", slot: "breakfast", alsoFits: ["snack"], prepMinutes: 2, calories: 330, proteinG: 33, emoji: "🍌",
    tags: ["vegetarian", "microwave_only", "no_cook", "high_protein"],
    ingredients: [pantry("Vanilla protein powder", 1, "scoop"), dairy("Milk", 1, "cup"), produce("Banana", 1)],
    steps: ["Add milk to a shaker or blender.", "Add protein powder.", "Shake or blend until smooth.", "Enjoy with the banana."],
  },
  {
    id: "m07", name: "Rotisserie Chicken Rice Bowl", slot: "lunch", prepMinutes: 5, calories: 520, proteinG: 45, emoji: "🍗",
    tags: ["microwave_only", "high_protein"],
    ingredients: [meat("Rotisserie chicken", 5, "oz"), pantry("Microwave rice cup", 1), pantry("Frozen broccoli", 1, "cup"), pantry("Teriyaki sauce", 1, "tbsp")],
    steps: ["Microwave the rice and broccoli according to the package.", "Heat the chicken 60–90 seconds until hot.", "Combine in a bowl.", "Add sauce and microwave 30 seconds more."],
  },
  {
    id: "m08", name: "Tuna Salad Whole-Wheat Wrap", slot: "lunch", prepMinutes: 5, calories: 410, proteinG: 38, emoji: "🐟",
    tags: ["microwave_only", "no_cook", "high_protein"],
    ingredients: [meat("Tuna pouch (5 oz)", 1, "pouch"), pantry("Light mayo", 1, "tbsp"), pantry("Whole-wheat tortilla", 1), produce("Celery", 0.25, "cup")],
    steps: ["Mix the tuna, mayo, and chopped celery.", "Spoon it onto the tortilla.", "Roll tightly."],
  },
  {
    id: "m09", name: "Microwave Chicken Quesadilla", slot: "lunch", prepMinutes: 6, calories: 470, proteinG: 40, emoji: "🧀",
    tags: ["microwave_only", "high_protein"],
    ingredients: [pantry("High-protein tortilla", 1), meat("Canned chicken", 4, "oz"), dairy("Shredded Mexican cheese", 1 / 3, "cup"), pantry("Salsa", 2, "tbsp")],
    steps: ["Drain the chicken and spread it over half the tortilla.", "Add the cheese and fold.", "Microwave 60–90 seconds until hot and melted.", "Slice and dip in salsa."],
  },
  {
    id: "m10", name: "Chickpea & Feta Power Salad", slot: "lunch", prepMinutes: 6, calories: 430, proteinG: 24, emoji: "🥗",
    tags: ["vegetarian", "microwave_only", "no_cook"],
    ingredients: [pantry("Chickpeas", 1, "can"), dairy("Feta", 1 / 3, "cup"), produce("Cucumber", 0.5), produce("Cherry tomatoes", 0.5, "cup"), produce("Bagged salad", 2, "cup"), pantry("Greek dressing", 2, "tbsp")],
    steps: ["Drain and rinse the chickpeas.", "Chop the cucumber and halve the tomatoes.", "Toss everything over the salad.", "Top with feta and dressing."],
  },
  {
    id: "m11", name: "Turkey & Cheese Roll-Up Box", slot: "lunch", alsoFits: ["dinner"], prepMinutes: 4, calories: 380, proteinG: 36, emoji: "🦃",
    tags: ["microwave_only", "no_cook", "high_protein"],
    ingredients: [meat("Deli turkey breast", 5, "oz"), dairy("String cheese", 2), produce("Baby carrots", 1, "cup"), pantry("Whole-grain crackers", 10)],
    steps: ["Wrap the turkey around the string cheese.", "Slice into bite-size rolls.", "Pack with the carrots and crackers."],
  },
  {
    // alsoFits dinner is an addition to the blueprint: without it, vegetarians have a
    // single dinner (m17) for all 30 days and nothing to swap it with.
    id: "m12", name: "Microwave Black Bean Burrito Bowl", slot: "lunch", alsoFits: ["dinner"], prepMinutes: 6, calories: 490, proteinG: 26, emoji: "🫘",
    tags: ["vegetarian", "microwave_only", "high_protein"],
    ingredients: [pantry("Black beans", 0.75, "cup"), pantry("Microwave rice cup", 1), dairy("Shredded cheese", 0.25, "cup"), dairy("Plain nonfat Greek yogurt", 2, "tbsp"), pantry("Salsa", 0.25, "cup")],
    steps: ["Microwave the rice according to the package.", "Rinse the beans and heat 60–90 seconds until hot.", "Combine in a bowl and top with cheese and salsa.", "Finish with the yogurt as sour cream."],
  },
  {
    id: "m13", name: "Air-Fryer Chicken Tenders & Veggies", slot: "dinner", prepMinutes: 10, calories: 480, proteinG: 46, emoji: "🍽️",
    tags: ["high_protein"],
    ingredients: [meat("Frozen breaded chicken tenders", 5, "oz"), pantry("Frozen steam-in-bag vegetables", 1, "bag")],
    steps: ["Preheat the air fryer or oven.", "Cook the tenders for the package time, until hot throughout.", "Steam the vegetables in the bag.", "Season to taste, plate, and eat."],
  },
  {
    id: "m14", name: "Microwave Teriyaki Chicken Bowl", slot: "dinner", prepMinutes: 6, calories: 510, proteinG: 42, emoji: "🍱",
    tags: ["microwave_only", "high_protein"],
    ingredients: [meat("Frozen grilled chicken strips", 5, "oz"), pantry("Microwave rice cup", 1), pantry("Frozen stir-fry vegetables", 1, "cup"), pantry("Teriyaki sauce", 2, "tbsp")],
    steps: ["Microwave the rice and vegetables according to the package.", "Heat the chicken for the package time until hot.", "Combine in a bowl.", "Add sauce and microwave 30 seconds more."],
  },
  {
    id: "m15", name: "Salmon Rice & Green Beans", slot: "dinner", prepMinutes: 8, calories: 540, proteinG: 38, emoji: "🍣",
    tags: ["microwave_only", "high_protein"],
    ingredients: [meat("Salmon fillet or pouch", 5, "oz"), pantry("Microwave rice cup", 1), pantry("Frozen green beans", 1, "cup")],
    steps: ["Microwave the rice and green beans according to the package.", "Cook the salmon covered until it flakes easily (a pouch just needs warming).", "Combine in a bowl.", "Season to taste."],
  },
  {
    id: "m16", name: "Turkey Meatballs & Marinara Pasta", slot: "dinner", prepMinutes: 10, calories: 560, proteinG: 40, emoji: "🍝",
    tags: ["microwave_only", "high_protein"],
    ingredients: [meat("Frozen turkey meatballs", 6), pantry("Protein or whole-wheat pasta", 2, "oz"), pantry("Marinara sauce", 0.5, "cup")],
    steps: ["Cover the pasta with water and microwave for the package time, then drain.", "Heat the meatballs for the package time until hot.", "Combine with the marinara.", "Microwave 30–60 seconds more."],
  },
  {
    id: "m17", name: "Veggie Egg Fried Rice", slot: "dinner", prepMinutes: 9, calories: 450, proteinG: 27, emoji: "🍚",
    tags: ["vegetarian", "microwave_only", "high_protein"],
    ingredients: [pantry("Microwave rice cup", 1), dairy("Eggs", 2), dairy("Liquid egg whites", 0.5, "cup"), pantry("Frozen peas & carrots", 0.75, "cup"), pantry("Soy sauce", 1, "tbsp")],
    steps: ["Microwave the rice and vegetables according to the package.", "Whisk eggs and egg whites; microwave, stirring every 45 seconds, until set.", "Break up the eggs and mix everything together.", "Add soy sauce and microwave 30 seconds more."],
  },
  {
    id: "m18", name: "Shrimp Taco Lettuce Wraps", slot: "dinner", prepMinutes: 8, calories: 420, proteinG: 36, emoji: "🌮",
    tags: ["high_protein"],
    ingredients: [meat("Frozen cooked shrimp", 6, "oz"), pantry("Corn tortillas", 3), produce("Shredded cabbage slaw", 1, "cup"), produce("Lime", 0.5), dairy("Plain nonfat Greek yogurt", 2, "tbsp")],
    steps: ["Thaw the shrimp, then warm in a pan 2–3 minutes until hot.", "Warm the tortillas.", "Fill with shrimp and slaw.", "Top with yogurt and a squeeze of lime."],
  },
  {
    id: "m19", name: "Sheet-Pan Chicken Sausage & Peppers", slot: "dinner", prepMinutes: 10, calories: 470, proteinG: 34, emoji: "🫑",
    tags: ["high_protein"],
    ingredients: [meat("Pre-cooked chicken sausage links", 2), produce("Bell peppers", 1, "cup"), produce("Onion", 0.5), pantry("Olive oil", 1, "tsp")],
    steps: ["Preheat the oven or air fryer.", "Slice the sausage, peppers, and onion; toss with oil.", "Cook until the sausage is hot and the peppers are tender.", "Season to taste, plate, and eat."],
  },
  {
    id: "m20", name: "Greek Yogurt Protein Cup", slot: "snack", prepMinutes: 1, calories: 150, proteinG: 17, emoji: "🥛",
    tags: ["vegetarian", "microwave_only", "no_cook"],
    ingredients: [dairy("Greek yogurt cup (5.3 oz)", 1)],
    steps: ["Grab a cup from the fridge.", "Stir.", "Eat — done in under 3 minutes."],
  },
  {
    id: "m21", name: "Protein Shake", slot: "snack", prepMinutes: 1, calories: 180, proteinG: 30, emoji: "🥤",
    tags: ["vegetarian", "microwave_only", "no_cook", "high_protein"],
    ingredients: [dairy("Ready-to-drink protein shake", 1, "bottle")],
    steps: ["Chill the shake.", "Shake well and drink.", "No bottle? Shake 1 scoop of protein powder with 1 cup of water."],
  },
  {
    id: "m22", name: "String Cheese & Turkey Jerky", slot: "snack", prepMinutes: 1, calories: 200, proteinG: 22, emoji: "🧀",
    tags: ["microwave_only", "no_cook"],
    ingredients: [dairy("String cheese", 1), meat("Turkey jerky", 1, "oz")],
    steps: ["Unwrap the string cheese.", "Portion out the jerky.", "Eat — done in under 3 minutes."],
  },
  {
    id: "m23", name: "Hard-Boiled Eggs & Apple", slot: "snack", prepMinutes: 2, calories: 230, proteinG: 13, emoji: "🍎",
    tags: ["vegetarian", "microwave_only", "no_cook"],
    ingredients: [dairy("Pre-peeled hard-boiled eggs", 2), produce("Apple", 1)],
    steps: ["Open the eggs and season them.", "Slice the apple.", "Eat — done in under 3 minutes."],
  },
  {
    id: "m24", name: "Cottage Cheese & Pineapple Cup", slot: "snack", prepMinutes: 2, calories: 190, proteinG: 20, emoji: "🍍",
    tags: ["vegetarian", "microwave_only", "no_cook"],
    ingredients: [dairy("Low-fat cottage cheese", 0.75, "cup"), produce("Pineapple chunks", 0.5, "cup")],
    steps: ["Add the cottage cheese to a bowl.", "Top with pineapple.", "Eat — done in under 3 minutes."],
  },
  // Higher-protein vegetarian meals. Figures are added up from standard values per ingredient.
  {
    id: "m25", name: "Edamame & Egg White Rice Bowl", slot: "lunch", alsoFits: ["dinner"], prepMinutes: 7, calories: 390, proteinG: 41, emoji: "🍚",
    tags: ["vegetarian", "microwave_only", "high_protein"],
    ingredients: [pantry("Frozen shelled edamame", 1, "cup"), dairy("Liquid egg whites", 0.75, "cup"), pantry("Microwave rice cup", 0.5), pantry("Soy sauce", 1, "tbsp")],
    steps: ["Microwave the edamame and rice according to the package.", "Microwave the egg whites, stirring every 45 seconds, until set.", "Break up the eggs and mix everything together.", "Add the soy sauce."],
  },
  {
    id: "m26", name: "Cheesy Marinara Egg Bake", slot: "dinner", alsoFits: ["lunch"], prepMinutes: 9, calories: 415, proteinG: 46, emoji: "🍅",
    tags: ["vegetarian", "microwave_only", "high_protein"],
    ingredients: [dairy("Low-fat cottage cheese", 1, "cup"), dairy("Liquid egg whites", 0.5, "cup"), pantry("Marinara sauce", 0.5, "cup"), dairy("Shredded cheese", 0.25, "cup")],
    steps: ["Stir the cottage cheese and egg whites together in a microwave-safe bowl.", "Microwave 4–5 minutes, stirring once, until the eggs are set.", "Top with the marinara and cheese.", "Microwave 1 minute more, until the cheese melts."],
  },
  {
    id: "m27", name: "Tofu, Edamame & Broccoli Stir-Fry", slot: "dinner", prepMinutes: 10, calories: 355, proteinG: 34, emoji: "🥦",
    tags: ["vegetarian", "high_protein"],
    ingredients: [produce("Extra-firm tofu", 7, "oz"), pantry("Frozen shelled edamame", 0.5, "cup"), pantry("Frozen broccoli", 1, "cup"), pantry("Soy sauce", 1, "tbsp")],
    steps: ["Pat the tofu dry and cut it into cubes.", "Brown the tofu in a nonstick pan for 5 minutes.", "Add the edamame and broccoli and cook until hot.", "Stir in the soy sauce."],
  },
  {
    id: "m28", name: "Egg White, Spinach & Feta Wrap", slot: "lunch", alsoFits: ["dinner"], prepMinutes: 6, calories: 370, proteinG: 37, emoji: "🌯",
    tags: ["vegetarian", "microwave_only", "high_protein"],
    ingredients: [dairy("Liquid egg whites", 1, "cup"), dairy("Feta", 0.25, "cup"), produce("Spinach", 1, "cup"), pantry("Whole-wheat tortilla", 1)],
    steps: ["Microwave the egg whites and spinach, stirring every 45 seconds, until set.", "Drain any liquid.", "Fill the tortilla, add the feta, and roll it up."],
  },
];
