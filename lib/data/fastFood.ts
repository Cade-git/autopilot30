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
];

export const getFastFood = (id: string) => FAST_FOOD.find((f) => f.id === id);
