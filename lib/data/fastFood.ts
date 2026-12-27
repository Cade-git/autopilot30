import type { FastFoodOrder } from "../types";

/** US chain nutrition values. Re-check against each chain's nutrition page before selling. */
export const FAST_FOOD: FastFoodOrder[] = [
  { id: "f01", chain: "Chick-fil-A", order: "Grilled Nuggets (12 ct) + Kale Crunch Side", calories: 370, proteinG: 42, vegetarian: false, containsPork: false, tip: "Pick a light sauce, or skip it." },
  { id: "f02", chain: "Chipotle", order: "Chicken Bowl (white rice, black beans, fajita veggies, tomato salsa, lettuce, no cheese/sour cream)", calories: 570, proteinG: 45, vegetarian: false, containsPork: false, tip: "Extra salsa and lettuce keep it filling." },
  // Blueprint marks this pork-free, but an Egg McMuffin is made with Canadian bacon.
  { id: "f03", chain: "McDonald's", order: "Egg McMuffin + apple slices (breakfast menu)", calories: 325, proteinG: 17, vegetarian: false, containsPork: true, tip: "Breakfast hours only. Comes with Canadian bacon (pork)." },
  { id: "f04", chain: "Taco Bell", order: "Cantina Chicken Bowl, no sour cream, skip the Avocado Verde Salsa packet", calories: 560, proteinG: 26, vegetarian: false, containsPork: false, tip: "Ask for extra lettuce and pico." },
  { id: "f05", chain: "Wendy's", order: "Grilled Chicken Ranch Wrap", calories: 410, proteinG: 27, vegetarian: false, containsPork: false, tip: "Skip extra ranch if you want it lighter." },
  { id: "f06", chain: "Starbucks", order: "Egg White & Roasted Red Pepper Egg Bites + Spinach, Feta & Egg White Wrap", calories: 460, proteinG: 32, vegetarian: true, containsPork: false, tip: "Pair with plain coffee, tea, or water." },
  { id: "f07", chain: "Subway", order: "6\" Oven-Roasted Turkey on Hearty Multigrain, double turkey, all veggies, mustard", calories: 315, proteinG: 31, vegetarian: false, containsPork: false, tip: "Mustard or vinegar instead of mayo." },
  { id: "f08", chain: "Panera", order: "Greek Salad with Chicken (whole), dressing on the side — use half", calories: 540, proteinG: 30, vegetarian: false, containsPork: false, tip: "Ask for dressing on the side." },
  { id: "f09", chain: "Panda Express", order: "Grilled Teriyaki Chicken + Super Greens (bowl)", calories: 460, proteinG: 46, vegetarian: false, containsPork: false, tip: "Ask for teriyaki sauce on the side." },
  { id: "f10", chain: "Jimmy John's", order: "Turkey Tom Unwich (lettuce wrap), add turkey", calories: 310, proteinG: 29, vegetarian: false, containsPork: false, tip: "Say “Unwich” to get the lettuce wrap." },
  { id: "f11", chain: "Chipotle", order: "Double Chicken Salad Bowl, fajita veggies, tomato salsa, lettuce, no rice", calories: 430, proteinG: 64, vegetarian: false, containsPork: false, tip: "No rice, no cheese, double chicken." },
  { id: "f12", chain: "Chipotle", order: "Sofritas Bowl, black beans, fajita veggies, tomato salsa, lettuce, no cheese/sour cream", calories: 525, proteinG: 24, vegetarian: true, containsPork: false, tip: "Vegetarian. Skip cheese and sour cream." },
  { id: "f13", chain: "Chick-fil-A", order: "Grilled Chicken Sandwich, no mayo, fruit cup", calories: 440, proteinG: 29, vegetarian: false, containsPork: false, tip: "No mayo. Ask for no butter on the bun." },
  { id: "f14", chain: "Chick-fil-A", order: "Egg White Grill + fruit cup (breakfast)", calories: 360, proteinG: 26, vegetarian: false, containsPork: false, tip: "Breakfast hours. Skip the jelly if you want it lighter." },
  { id: "f15", chain: "Starbucks", order: "Chicken & Maple Butter Egg Bites + Egg White & Roasted Red Pepper Egg Bites", calories: 340, proteinG: 24, vegetarian: false, containsPork: false, tip: "Two egg-bite packs. Water or unsweet tea." },
  { id: "f16", chain: "Starbucks", order: "Rolled & Steel-Cut Oatmeal + Egg White & Roasted Red Pepper Egg Bites", calories: 340, proteinG: 17, vegetarian: true, containsPork: false, tip: "Vegetarian. Skip brown sugar and nuts if you dislike them." },
  { id: "f17", chain: "Panera", order: "Mediterranean Bowl with chicken, dressing on the side", calories: 510, proteinG: 32, vegetarian: false, containsPork: false, tip: "Dressing on the side. Ask for extra chicken if available." },
  { id: "f18", chain: "Panera", order: "Greek Salad, no chicken, dressing on the side + Ten Vegetable Soup cup", calories: 430, proteinG: 16, vegetarian: true, containsPork: false, tip: "Vegetarian. Use half the dressing." },
  { id: "f19", chain: "Subway", order: "6\" Rotisserie-Style Chicken on Hearty Multigrain, double chicken, all veggies, mustard", calories: 380, proteinG: 40, vegetarian: false, containsPork: false, tip: "No mayo, double chicken." },
  { id: "f20", chain: "Subway", order: "Veggie Delite salad bowl, extra cheese, avocado, mustard", calories: 280, proteinG: 14, vegetarian: true, containsPork: false, tip: "Vegetarian. No mayo. Add beans if the store has them." },
  { id: "f21", chain: "Panda Express", order: "String Bean Chicken Breast + Super Greens", calories: 310, proteinG: 24, vegetarian: false, containsPork: false, tip: "Sauce already on the chicken; skip extra sauce cups." },
  { id: "f22", chain: "Panda Express", order: "Eggplant Tofu + Super Greens", calories: 360, proteinG: 14, vegetarian: true, containsPork: false, tip: "Vegetarian. Ask for sauce on the side." },
  { id: "f23", chain: "McDonald's", order: "2 Egg McMuffins, no Canadian bacon + apple slices", calories: 490, proteinG: 26, vegetarian: false, containsPork: false, tip: "Breakfast hours. Ask to hold the Canadian bacon (pork)." },
  { id: "f24", chain: "Wendy's", order: "Grilled Chicken Sandwich, no mayo + apple bites", calories: 430, proteinG: 35, vegetarian: false, containsPork: false, tip: "No mayo. Side salad instead of fries." },
  { id: "f25", chain: "Wendy's", order: "Apple Pecan Salad with grilled chicken, light dressing", calories: 420, proteinG: 32, vegetarian: false, containsPork: false, tip: "Dressing on the side. Skip the candied pecans if you want it lighter." },
];

export const getFastFood = (id: string) => FAST_FOOD.find((f) => f.id === id);
