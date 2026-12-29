/**
 * The meals and orders EasyLean shipped before the library moved to the database. Plans, favorites, swaps and history
 * still name them, so each one points at the closest meal we have now: same slot, similar calories and protein, and a
 * vegetarian meal always becomes a vegetarian meal. Never remove a line.
 */
export const LEGACY_MEALS: Record<string, { to: string; slot: "breakfast" | "lunch" | "dinner" | "snack"; kcal: number; proteinG: number; vegetarian: boolean }> = {
  m01: { to: "el178", slot: "breakfast", kcal: 330, proteinG: 28, vegetarian: true }, // Greek Yogurt Power Bowl -> Protein Pancakes
  m02: { to: "el198", slot: "breakfast", kcal: 420, proteinG: 38, vegetarian: true }, // Protein Overnight Oats -> Greek Yogurt Parfait
  m03: { to: "el191", slot: "breakfast", kcal: 310, proteinG: 44, vegetarian: false }, // Microwave Egg White & Turkey Sausage Scramble -> Turkey Sausage and Egg Scramble
  m04: { to: "el166", slot: "breakfast", kcal: 222, proteinG: 24, vegetarian: true }, // Cottage Cheese & Berry Bowl -> Veggie Egg Muffins
  m05: { to: "el186", slot: "breakfast", kcal: 390, proteinG: 30, vegetarian: true }, // Egg & Cheese Breakfast Wrap -> Overnight Oats
  m06: { to: "el194", slot: "breakfast", kcal: 330, proteinG: 33, vegetarian: true }, // Protein Shake & Banana -> Veggie Omelet
  m07: { to: "el073", slot: "lunch", kcal: 475, proteinG: 50, vegetarian: false }, // Rotisserie Chicken Rice Bowl -> Chicken Enchilada Soup
  m08: { to: "el133", slot: "lunch", kcal: 345, proteinG: 38, vegetarian: false }, // Tuna Salad Whole-Wheat Wrap -> Garlic Shrimp and Quinoa Bowls
  m09: { to: "el093", slot: "lunch", kcal: 470, proteinG: 48, vegetarian: false }, // Microwave Chicken Quesadilla -> Chicken and Rice Soup
  m10: { to: "el150", slot: "lunch", kcal: 667, proteinG: 28, vegetarian: true }, // Chickpea & Feta Power Salad -> Lentil Shepherd's Pie
  m11: { to: "el095", slot: "lunch", kcal: 556, proteinG: 41, vegetarian: false }, // Turkey & Cheese Roll-Up Box -> Arroz con Pollo
  m12: { to: "el150", slot: "lunch", kcal: 539, proteinG: 26, vegetarian: true }, // Microwave Black Bean Burrito Bowl -> Lentil Shepherd's Pie
  m13: { to: "el084", slot: "dinner", kcal: 480, proteinG: 26, vegetarian: false }, // Air-Fryer Chicken Tenders & Veggies -> Thai Chicken Curry
  m14: { to: "el082", slot: "dinner", kcal: 461, proteinG: 42, vegetarian: false }, // Microwave Teriyaki Chicken Bowl -> Butter Chicken
  m15: { to: "el136", slot: "dinner", kcal: 540, proteinG: 38, vegetarian: false }, // Salmon Rice & Green Beans -> Baked Salmon with Potatoes
  m16: { to: "el125", slot: "dinner", kcal: 409, proteinG: 28, vegetarian: false }, // Turkey Meatballs & Marinara Pasta -> Skillet Tomato Chicken
  m17: { to: "el149", slot: "dinner", kcal: 450, proteinG: 35, vegetarian: true }, // Veggie Egg Fried Rice -> Vegetarian Chili
  m18: { to: "el144", slot: "dinner", kcal: 420, proteinG: 50, vegetarian: false }, // Shrimp Corn Tacos -> Blackened Tilapia Tacos
  m19: { to: "el127", slot: "dinner", kcal: 376, proteinG: 34, vegetarian: false }, // Sheet-Pan Chicken Sausage & Peppers -> Chicken and Potatoes with Carrots
  m20: { to: "el205", slot: "snack", kcal: 89, proteinG: 16, vegetarian: true }, // Greek Yogurt Protein Cup -> Greek Yogurt Ranch Dip with Veggies
  m21: { to: "el217", slot: "snack", kcal: 180, proteinG: 30, vegetarian: true }, // Protein Shake -> Greek Yogurt with Berries
  m22: { to: "el211", slot: "snack", kcal: 140, proteinG: 18, vegetarian: false }, // String Cheese & Turkey Jerky -> Tuna Salad Cucumber Bites
  m23: { to: "el222", slot: "snack", kcal: 251, proteinG: 13, vegetarian: true }, // Hard-Boiled Eggs & Apple -> Peanut Butter Protein Balls
  m24: { to: "el207", slot: "snack", kcal: 190, proteinG: 20, vegetarian: true }, // Cottage Cheese & Pineapple Cup -> Peanut Butter Protein Bars
  m25: { to: "el151", slot: "lunch", kcal: 390, proteinG: 41, vegetarian: true }, // Edamame & Egg White Rice Bowl -> Lentil Soup
  m26: { to: "el149", slot: "dinner", kcal: 415, proteinG: 46, vegetarian: true }, // Cheesy Marinara Egg Bake -> Vegetarian Chili
  m27: { to: "el162", slot: "dinner", kcal: 355, proteinG: 34, vegetarian: true }, // Tofu, Edamame & Broccoli Stir-Fry -> Breakfast-Style Egg Tacos
  m28: { to: "el163", slot: "lunch", kcal: 370, proteinG: 37, vegetarian: true }, // Egg White, Spinach & Feta Wrap -> Chickpea and Lentil Vegetable Soup
  m29: { to: "el171", slot: "breakfast", kcal: 235, proteinG: 40, vegetarian: true }, // Cottage Cheese Egg White Scramble Bowl -> Broccoli Cheddar Crustless Quiche
  m30: { to: "el195", slot: "breakfast", kcal: 365, proteinG: 22, vegetarian: true }, // Peanut Butter Banana Protein Toast -> Breakfast Potatoes with Eggs
  m31: { to: "el191", slot: "breakfast", kcal: 401, proteinG: 44, vegetarian: false }, // Turkey Sausage Breakfast Burrito -> Turkey Sausage and Egg Scramble
  m32: { to: "el197", slot: "breakfast", kcal: 395, proteinG: 37, vegetarian: true }, // Berry Almond Protein Smoothie -> Bagel with Eggs
  m33: { to: "el192", slot: "breakfast", kcal: 405, proteinG: 27, vegetarian: true }, // Smoky Black Bean Breakfast Bowl -> Scrambled Eggs and Toast
  m34: { to: "el194", slot: "breakfast", kcal: 336, proteinG: 28, vegetarian: false }, // Chicken Sausage, Egg & Spinach Plate -> Veggie Omelet
  m35: { to: "el186", slot: "breakfast", kcal: 351, proteinG: 31, vegetarian: true }, // Greek Yogurt Peanut Butter Crunch Bowl -> Overnight Oats
  m36: { to: "el068", slot: "lunch", kcal: 460, proteinG: 47, vegetarian: false }, // Chicken Hummus Veggie Wrap -> Buffalo Chicken Rice Bowls
  m37: { to: "el148", slot: "lunch", kcal: 410, proteinG: 47, vegetarian: false }, // Tuna White Bean Salad Bowl -> Classic Tuna Salad Sandwiches
  m38: { to: "el094", slot: "lunch", kcal: 332, proteinG: 35, vegetarian: false }, // BBQ Chicken Sweet Potato Bowl -> Healthy Chicken Pot Pie
  m39: { to: "el098", slot: "lunch", kcal: 404, proteinG: 39, vegetarian: false }, // Buffalo Chicken Rice Bowl -> Chicken Quesadillas
  m40: { to: "el158", slot: "lunch", kcal: 516, proteinG: 29, vegetarian: true }, // Tofu Peanut Rice Bowl -> Baked Mac and Cheese with Broccoli
  m41: { to: "el090", slot: "lunch", kcal: 486, proteinG: 45, vegetarian: false }, // Cottage Cheese Chicken Salad Plate -> General Tso Chicken
  m42: { to: "el161", slot: "lunch", kcal: 460, proteinG: 24, vegetarian: true }, // Egg & Avocado Protein Toast -> Bean and Cheese Burritos
  m43: { to: "el131", slot: "dinner", kcal: 416, proteinG: 41, vegetarian: false }, // Honey Garlic Salmon & Broccoli -> Shrimp Saganaki with Rice
  m44: { to: "el071", slot: "dinner", kcal: 568, proteinG: 38, vegetarian: false }, // Turkey Taco Rice Bowl -> Chicken Fajitas
  m45: { to: "el083", slot: "dinner", kcal: 480, proteinG: 39, vegetarian: false }, // Air-Fryer Chicken Fajita Bowl -> Chicken Curry
  m46: { to: "el145", slot: "dinner", kcal: 454, proteinG: 55, vegetarian: false }, // Shrimp Fried Rice -> Cod Fish Tacos
  m47: { to: "el016", slot: "dinner", kcal: 529, proteinG: 30, vegetarian: false }, // Turkey Meatball Zucchini Marinara Bowl -> Cheesy Beef Macaroni Casserole
  m48: { to: "el151", slot: "dinner", kcal: 368, proteinG: 28, vegetarian: true }, // Tofu Veggie Peanut Stir-Fry -> Lentil Soup
  m49: { to: "el158", slot: "dinner", kcal: 536, proteinG: 39, vegetarian: true }, // Chickpea Spinach Egg Curry Bowl -> Baked Mac and Cheese with Broccoli
  m50: { to: "el210", slot: "snack", kcal: 224, proteinG: 11, vegetarian: true }, // Apple Peanut Butter Protein Plate -> Seven Layer Dip Cups
  m51: { to: "el201", slot: "snack", kcal: 185, proteinG: 16, vegetarian: false }, // Hummus Turkey Roll-Ups -> Egg Salad Lettuce Cups
  m52: { to: "el217", slot: "snack", kcal: 185, proteinG: 32, vegetarian: true }, // Chocolate Protein Yogurt Pudding -> Greek Yogurt with Berries
  m53: { to: "el201", slot: "snack", kcal: 188, proteinG: 19, vegetarian: true }, // Edamame Sea Salt Snack Cup -> Egg Salad Lettuce Cups
  m54: { to: "el209", slot: "snack", kcal: 142, proteinG: 19, vegetarian: false }, // Tuna Cucumber Bites -> Buffalo Chicken Dip
  m55: { to: "el200", slot: "snack", kcal: 152, proteinG: 18, vegetarian: true }, // Cottage Cheese Everything Bagel Bowl -> Deviled Eggs
  m56: { to: "el202", slot: "snack", kcal: 142, proteinG: 14, vegetarian: false }, // Jerky Almond Trail Mix Cup -> Hard-Boiled Eggs
  m57: { to: "el188", slot: "breakfast", kcal: 368, proteinG: 32, vegetarian: true }, // Banana Cinnamon Protein Oats -> Egg and Cheese Breakfast Sandwich
  m58: { to: "el176", slot: "breakfast", kcal: 286, proteinG: 28, vegetarian: false }, // Smoked Salmon Cucumber Plate -> Vegetarian Breakfast Casserole
  m59: { to: "el180", slot: "breakfast", kcal: 342, proteinG: 29, vegetarian: true }, // Tofu Scramble Breakfast Bowl -> Banana Pancakes
  m60: { to: "el087", slot: "lunch", kcal: 412, proteinG: 42, vegetarian: false }, // Chicken Avocado Lettuce Bowl -> Chicken Teriyaki Bowls
  m61: { to: "el030", slot: "lunch", kcal: 498, proteinG: 41, vegetarian: false }, // Lean Beef Rice Power Bowl -> Beef Stroganoff Soup
  m62: { to: "el149", slot: "lunch", kcal: 438, proteinG: 22, vegetarian: true }, // Hummus Chickpea Veggie Wrap -> Vegetarian Chili
  m63: { to: "el118", slot: "dinner", kcal: 456, proteinG: 44, vegetarian: false }, // Lemon Herb Chicken & Potatoes -> Chicken Fajita Pasta
  m64: { to: "el130", slot: "dinner", kcal: 428, proteinG: 40, vegetarian: false }, // Garlic Cod Rice Bowl -> Garlic Butter Shrimp Scampi
  m65: { to: "el160", slot: "dinner", kcal: 446, proteinG: 21, vegetarian: true }, // Black Bean Sweet Potato Bowl -> Egg Fried Rice with Vegetables
  m66: { to: "el223", slot: "snack", kcal: 198, proteinG: 16, vegetarian: false }, // Turkey Stick Apple Plate -> Stuffed Bagel Bites
  m67: { to: "el218", slot: "snack", kcal: 312, proteinG: 31, vegetarian: true }, // Chocolate Banana Protein Smoothie -> Egg Salad Sandwich
  m68: { to: "el224", slot: "snack", kcal: 214, proteinG: 9, vegetarian: true }, // Rice Cake Peanut Butter Crunch -> Edamame-Style Chickpea Snack
};

export const LEGACY_ORDERS: Record<string, string> = {
  f01: "ff-chick-fil-a-grilled-nuggets-12-ct-kale-crunch-side", // Chick-fil-A: 370 kcal -> Chick-fil-A: 370 kcal
  f02: "ff-chipotle-chicken-bowl", // Chipotle: 570 kcal -> Chipotle: 570 kcal
  f03: "ff-mcdonalds-mccrispy-strips-3-piece", // McDonald's: 325 kcal -> McDonald's: 400 kcal
  f04: "ff-taco-bell-cantina-chicken-rolled-quesadilla", // Taco Bell: 560 kcal -> Taco Bell: 566 kcal
  f05: "ff-wendys-apple-pecan-salad", // Wendy's: 410 kcal -> Wendy's: 420 kcal
  f06: "ff-starbucks-egg-white-roasted-red-pepper-egg-bites-spinach", // Starbucks: 460 kcal -> Starbucks: 460 kcal
  f07: "ff-subway-6-oven-roasted-turkey-on-hearty-multigrain-fresh-f", // Subway: 315 kcal -> Subway: 330 kcal
  f08: "ff-panera-bread-chicken-caesar-wrap", // Panera: 540 kcal -> Panera Bread: 480 kcal
  f09: "ff-panda-express-bowl-grilled-teriyaki-chicken-super-greens", // Panda Express: 460 kcal -> Panda Express: 460 kcal
  f10: "ff-jimmy-johns-turkey-tom-unwich", // Jimmy John's: 310 kcal -> Jimmy John's: 310 kcal
  f11: "ff-chipotle-double-chicken-bowl", // Chipotle: 430 kcal -> Chipotle: 540 kcal
  f12: "ff-chipotle-double-sofritas-bowl", // Chipotle: 525 kcal -> Chipotle: 590 kcal
  f13: "ff-chick-fil-a-grilled-nuggets-12-ct-kale-crunch-side", // Chick-fil-A: 440 kcal -> Chick-fil-A: 370 kcal
  f14: "ff-chick-fil-a-hash-brown-scramble-bowl-with-grilled-filet", // Chick-fil-A: 360 kcal -> Chick-fil-A: 410 kcal
  f15: "ff-subway-6-oven-roasted-turkey-on-hearty-multigrain-fresh-f", // Starbucks: 340 kcal -> Subway: 330 kcal
  f16: "ff-starbucks-egg-white-roasted-red-pepper-egg-bites-spinach", // Starbucks: 340 kcal -> Starbucks: 460 kcal
  f17: "ff-panera-bread-chicken-caesar-wrap", // Panera: 510 kcal -> Panera Bread: 480 kcal
  f18: "ff-starbucks-egg-white-roasted-red-pepper-egg-bites-spinach", // Panera: 430 kcal -> Starbucks: 460 kcal
  f19: "ff-subway-6-oven-roasted-turkey-on-hearty-multigrain-fresh-f", // Subway: 380 kcal -> Subway: 330 kcal
  f20: "ff-starbucks-egg-white-roasted-red-pepper-egg-bites-spinach", // Subway: 280 kcal -> Starbucks: 460 kcal
  f21: "ff-panda-express-bowl-grilled-teriyaki-chicken-super-greens", // Panda Express: 310 kcal -> Panda Express: 460 kcal
  f22: "ff-starbucks-egg-white-roasted-red-pepper-egg-bites-spinach", // Panda Express: 360 kcal -> Starbucks: 460 kcal
  f23: "ff-mcdonalds-mccrispy-strips-3-piece", // McDonald's: 490 kcal -> McDonald's: 400 kcal
  f24: "ff-wendys-3-pc-chicken-tenders", // Wendy's: 430 kcal -> Wendy's: 420 kcal
  f25: "ff-wendys-3-pc-chicken-tenders", // Wendy's: 420 kcal -> Wendy's: 420 kcal
};

const own = <T,>(map: Record<string, T>, id: string): T | undefined => (Object.hasOwn(map, id) ? map[id] : undefined);

/** The id we use today for any meal id ever saved. */
export const currentMealId = (id: string): string => own(LEGACY_MEALS, id)?.to ?? id;
export const currentOrderId = (id: string): string => own(LEGACY_ORDERS, id) ?? id;
export const isLegacyMealId = (id: string): boolean => Object.hasOwn(LEGACY_MEALS, id);
export const isLegacyOrderId = (id: string): boolean => Object.hasOwn(LEGACY_ORDERS, id);
