import type { FastFoodOrder } from "./types";

/** "I ate something else": a quick guess for a meal nobody has the numbers of. No food is ever logged item by item. */

export type EstimateSize = "small" | "medium" | "large";

const estimate = (size: EstimateSize, order: string, calories: number, proteinG: number, tip: string): FastFoodOrder => ({
  id: `est_${size}`, chain: "Something else", order, calories, proteinG, tip,
  // It suits everybody: they already ate it.
  vegetarian: true, containsPork: false,
});

/** Typical restaurant and home plates, rounded. The protein is on the careful side. */
export const ESTIMATES: readonly FastFoodOrder[] = [
  estimate("small", "A small meal", 400, 15, "A sandwich half, a bowl of soup, a slice of pizza"),
  estimate("medium", "A medium meal", 650, 25, "A normal plate, a burger, two slices of pizza"),
  estimate("large", "A large meal", 950, 35, "A restaurant plate with sides, a burger and fries"),
];

const BY_ID = new Map(ESTIMATES.map((e) => [e.id, e]));
export const isEstimateId = (id: string | undefined): boolean => !!id && BY_ID.has(id);
export const getEstimate = (id: string): FastFoodOrder | undefined => BY_ID.get(id);
