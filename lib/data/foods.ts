export interface FoodHit {
  id: string;
  name: string;
  brand: string;
  servingSize: string;
  calories: number;
  proteinG: number;
  carbs: number;
  fat: number;
  fiber: number;
  source: "usda" | "off" | "curated";
}

/** Built-in whole and branded foods so search still works when USDA or Open Food Facts is slow. */
export const CURATED_FOODS: FoodHit[] = [
  { id: "c-chicken-breast", name: "Chicken breast, cooked", brand: "", servingSize: "4 oz", calories: 187, proteinG: 35, carbs: 0, fat: 4, fiber: 0, source: "curated" },
  { id: "c-salmon", name: "Salmon, cooked", brand: "", servingSize: "4 oz", calories: 233, proteinG: 25, carbs: 0, fat: 14, fiber: 0, source: "curated" },
  { id: "c-egg", name: "Egg, large", brand: "", servingSize: "1 egg", calories: 72, proteinG: 6, carbs: 0, fat: 5, fiber: 0, source: "curated" },
  { id: "c-egg-whites", name: "Egg whites", brand: "", servingSize: "1 cup", calories: 126, proteinG: 26, carbs: 2, fat: 0, fiber: 0, source: "curated" },
  { id: "c-greek-yogurt", name: "Greek yogurt, nonfat plain", brand: "", servingSize: "1 cup", calories: 133, proteinG: 23, carbs: 9, fat: 1, fiber: 0, source: "curated" },
  { id: "c-cottage", name: "Cottage cheese, low-fat", brand: "", servingSize: "1 cup", calories: 163, proteinG: 28, carbs: 6, fat: 2, fiber: 0, source: "curated" },
  { id: "c-oats", name: "Rolled oats, dry", brand: "", servingSize: "0.5 cup", calories: 150, proteinG: 5, carbs: 27, fat: 3, fiber: 4, source: "curated" },
  { id: "c-rice", name: "White rice, cooked", brand: "", servingSize: "1 cup", calories: 206, proteinG: 4, carbs: 45, fat: 0, fiber: 1, source: "curated" },
  { id: "c-banana", name: "Banana", brand: "", servingSize: "1 medium", calories: 105, proteinG: 1, carbs: 27, fat: 0, fiber: 3, source: "curated" },
  { id: "c-apple", name: "Apple", brand: "", servingSize: "1 medium", calories: 95, proteinG: 0, carbs: 25, fat: 0, fiber: 4, source: "curated" },
  { id: "c-avocado", name: "Avocado", brand: "", servingSize: "0.5 fruit", calories: 120, proteinG: 2, carbs: 6, fat: 11, fiber: 5, source: "curated" },
  { id: "c-tofu", name: "Tofu, extra firm", brand: "", servingSize: "4 oz", calories: 94, proteinG: 10, carbs: 2, fat: 6, fiber: 1, source: "curated" },
  { id: "c-black-beans", name: "Black beans, cooked", brand: "", servingSize: "0.75 cup", calories: 170, proteinG: 11, carbs: 30, fat: 1, fiber: 11, source: "curated" },
  { id: "c-peanut-butter", name: "Peanut butter", brand: "", servingSize: "1 tbsp", calories: 96, proteinG: 4, carbs: 4, fat: 8, fiber: 1, source: "curated" },
  { id: "c-whey", name: "Whey protein powder", brand: "", servingSize: "1 scoop", calories: 120, proteinG: 24, carbs: 3, fat: 2, fiber: 1, source: "curated" },
  { id: "c-tuna", name: "Tuna, canned in water", brand: "", servingSize: "1 pouch (5 oz)", calories: 191, proteinG: 42, carbs: 0, fat: 1, fiber: 0, source: "curated" },
  { id: "c-shrimp", name: "Shrimp, cooked", brand: "", servingSize: "4 oz", calories: 112, proteinG: 23, carbs: 0, fat: 1, fiber: 0, source: "curated" },
  { id: "c-turkey", name: "Turkey breast, deli", brand: "", servingSize: "3 oz", calories: 90, proteinG: 18, carbs: 2, fat: 1, fiber: 0, source: "curated" },
  { id: "c-beef", name: "Lean ground beef, cooked", brand: "", servingSize: "4 oz", calories: 196, proteinG: 28, carbs: 0, fat: 9, fiber: 0, source: "curated" },
  { id: "c-milk", name: "Milk, 1%", brand: "", servingSize: "1 cup", calories: 102, proteinG: 8, carbs: 12, fat: 2, fiber: 0, source: "curated" },
  { id: "c-bread", name: "Whole-wheat bread", brand: "", servingSize: "1 slice", calories: 81, proteinG: 4, carbs: 14, fat: 1, fiber: 2, source: "curated" },
  { id: "c-tortilla", name: "High-protein tortilla", brand: "", servingSize: "1 tortilla", calories: 110, proteinG: 10, carbs: 16, fat: 3, fiber: 8, source: "curated" },
  { id: "c-broccoli", name: "Broccoli, cooked", brand: "", servingSize: "1 cup", calories: 55, proteinG: 4, carbs: 11, fat: 1, fiber: 5, source: "curated" },
  { id: "c-sweet-potato", name: "Sweet potato, baked", brand: "", servingSize: "1 medium", calories: 103, proteinG: 2, carbs: 24, fat: 0, fiber: 4, source: "curated" },
  { id: "c-almonds", name: "Almonds", brand: "", servingSize: "1 oz", calories: 164, proteinG: 6, carbs: 6, fat: 14, fiber: 4, source: "curated" },
  { id: "c-chobani", name: "Nonfat Greek Yogurt", brand: "Chobani", servingSize: "1 container (5.3 oz)", calories: 80, proteinG: 14, carbs: 6, fat: 0, fiber: 0, source: "curated" },
  { id: "c-fairlife", name: "Core Power Elite", brand: "Fairlife", servingSize: "1 bottle", calories: 230, proteinG: 42, carbs: 8, fat: 3, fiber: 1, source: "curated" },
  { id: "c-oikos", name: "Triple Zero Yogurt", brand: "Oikos", servingSize: "1 container", calories: 90, proteinG: 15, carbs: 7, fat: 0, fiber: 0, source: "curated" },
  { id: "c-eggs", name: "Eggs", brand: "", servingSize: "2 large", calories: 144, proteinG: 12, carbs: 1, fat: 10, fiber: 0, source: "curated" },
  { id: "c-oats-plain", name: "Oats", brand: "", servingSize: "0.5 cup dry", calories: 150, proteinG: 5, carbs: 27, fat: 3, fiber: 4, source: "curated" },
  { id: "c-rice-plain", name: "Rice, cooked", brand: "", servingSize: "1 cup", calories: 206, proteinG: 4, carbs: 45, fat: 0, fiber: 1, source: "curated" },
  { id: "c-chicken-plain", name: "Chicken breast", brand: "", servingSize: "4 oz", calories: 187, proteinG: 35, carbs: 0, fat: 4, fiber: 0, source: "curated" },
  { id: "c-salmon-plain", name: "Salmon", brand: "", servingSize: "4 oz", calories: 233, proteinG: 25, carbs: 0, fat: 14, fiber: 0, source: "curated" },
  { id: "c-greek-yogurt-plain", name: "Greek yogurt", brand: "", servingSize: "1 cup", calories: 133, proteinG: 23, carbs: 9, fat: 1, fiber: 0, source: "curated" },
  { id: "c-protein-shake", name: "Protein shake", brand: "", servingSize: "1 bottle", calories: 160, proteinG: 30, carbs: 5, fat: 3, fiber: 1, source: "curated" },
  { id: "c-chocolate", name: "Chocolate", brand: "", servingSize: "1 oz", calories: 155, proteinG: 2, carbs: 17, fat: 9, fiber: 2, source: "curated" },
  { id: "c-pizza", name: "Pizza, cheese", brand: "", servingSize: "1 slice", calories: 285, proteinG: 12, carbs: 36, fat: 10, fiber: 2, source: "curated" },
  { id: "c-nutella", name: "Nutella", brand: "Ferrero", servingSize: "2 tbsp", calories: 200, proteinG: 2, carbs: 22, fat: 12, fiber: 1, source: "curated" },
  { id: "c-cheerios", name: "Cheerios", brand: "General Mills", servingSize: "1 cup", calories: 100, proteinG: 3, carbs: 20, fat: 2, fiber: 3, source: "curated" },
];

function curatedHaystack(food: FoodHit): string {
  return `${food.name} ${food.brand}`.toLowerCase();
}

function tokenMatches(hay: string, token: string): boolean {
  if (hay.includes(token)) return true;
  if (token.endsWith("s") && token.length > 3 && hay.includes(token.slice(0, -1))) return true;
  return false;
}

export function searchCuratedFoods(query: string, limit = 12): FoodHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/\s+/).filter(Boolean);
  return CURATED_FOODS.filter((food) => {
    const hay = curatedHaystack(food);
    return hay.includes(q) || tokens.every((token) => tokenMatches(hay, token));
  }).slice(0, limit);
}
