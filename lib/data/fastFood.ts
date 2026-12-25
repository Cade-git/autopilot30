import type { FastFoodOrder } from "../types";

/** Approximate values. Re-check against each chain's nutrition page before selling. */
export const FAST_FOOD: FastFoodOrder[] = [
  { id: "f01", chain: "Chick-fil-A", order: "Grilled Nuggets (12 ct) + Kale Crunch Side", calories: 380, proteinG: 40, vegetarian: false, containsPork: false, tip: "Pick a light sauce, or skip it." },
  { id: "f02", chain: "Chipotle", order: "Chicken Burrito Bowl: white rice, black beans, fajita veggies, fresh tomato salsa, lettuce (no cheese, no sour cream)", calories: 510, proteinG: 45, vegetarian: false, containsPork: false, tip: "Extra salsa and lettuce keep it filling." },
  // Blueprint marks this pork-free, but an Egg McMuffin is made with Canadian bacon.
  { id: "f03", chain: "McDonald's", order: "Egg McMuffin + apple slices (breakfast menu)", calories: 325, proteinG: 17, vegetarian: false, containsPork: true, tip: "Breakfast hours only. Comes with Canadian bacon (pork)." },
  { id: "f04", chain: "Taco Bell", order: "Chicken Power Menu Bowl, no sour cream", calories: 460, proteinG: 26, vegetarian: false, containsPork: false, tip: "Ask for extra lettuce and pico." },
  { id: "f05", chain: "Wendy's", order: "Grilled Chicken Wrap + small chili", calories: 500, proteinG: 38, vegetarian: false, containsPork: false, tip: "The chili is the filling part. Eat it first." },
  { id: "f06", chain: "Starbucks", order: "Egg White & Roasted Red Pepper Egg Bites + Chicken & Hummus Protein Box", calories: 460, proteinG: 33, vegetarian: false, containsPork: false, tip: "Pair with plain coffee, tea, or water." },
  { id: "f07", chain: "Subway", order: "6″ Oven-Roasted Turkey on wheat, double turkey, all veggies, mustard", calories: 360, proteinG: 30, vegetarian: false, containsPork: false, tip: "Mustard or vinegar instead of mayo." },
  { id: "f08", chain: "Panera", order: "Greek Salad with Chicken, light dressing", calories: 440, proteinG: 34, vegetarian: false, containsPork: false, tip: "Ask for dressing on the side." },
  { id: "f09", chain: "Panda Express", order: "Grilled Teriyaki Chicken + Super Greens (bowl)", calories: 430, proteinG: 41, vegetarian: false, containsPork: false, tip: "Ask for teriyaki sauce on the side." },
  { id: "f10", chain: "Jimmy John's", order: "Turkey Tom Unwich (lettuce wrap), add turkey", calories: 330, proteinG: 32, vegetarian: false, containsPork: false, tip: "Say “Unwich” to get the lettuce wrap." },
];

export const getFastFood = (id: string) => FAST_FOOD.find((f) => f.id === id);
