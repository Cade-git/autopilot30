import { libraryVersion, setLibrary, type Library } from "../data/library";
import type { FastFoodOrder, Ingredient, Meal, MealProtein, MealSlot, MealTag } from "../types";
import seed from "./librarySeed.json";
import { asServer } from "./supabase";

/** How long one server keeps the library before it looks again. A new meal shows up within this time. */
const FRESH_MS = 5 * 60_000;
/** After a failure, sooner. */
const RETRY_MS = 30_000;

type Row = Record<string, unknown>;
const SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];
const PROTEINS: MealProtein[] = ["beef", "chicken", "seafood", "pork", "vegetarian"];
const AISLES = ["meat_deli", "dairy_eggs", "produce", "pantry_frozen"];
const text = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const amount = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
const isIngredient = (v: unknown): v is Ingredient => {
  const i = v as Partial<Ingredient> | null;
  return !!i && text(i.name) && amount(i.qty) && i.qty > 0 && text(i.unit) && AISLES.includes(i.aisle as string);
};

const seedServings = new Map(seed.meals.map((meal) => [meal.id, meal.recipeServings]));
/** The column is newer than the table (migration 113), so until it exists the bundled copy knows. */
const servingsOf = (row: Row): number => {
  const saved = row.recipe_servings;
  return Number.isInteger(saved) && (saved as number) >= 1 && (saved as number) <= 24 ? (saved as number) : seedServings.get(row.id as string) ?? 1;
};

/** A row somebody typed into the dashboard may be wrong. One bad row is left out and can't take the app down. */
export function mealFromRow(row: Row): Meal | null {
  const { ingredients, steps, tags } = row;
  if (
    !text(row.id) || !text(row.name) || !SLOTS.includes(row.slot as MealSlot) || !PROTEINS.includes(row.protein as MealProtein) ||
    ![row.prep_minutes, row.calories, row.protein_g, row.carbs_g, row.fat_g, row.fiber_g].every(amount) || !row.calories ||
    !Array.isArray(ingredients) || !ingredients.length || !ingredients.every(isIngredient) || !Array.isArray(steps) || !steps.every(text) || !Array.isArray(tags)
  ) return null;
  const vegetarian = row.protein === "vegetarian";
  const fits = Array.isArray(row.also_fits) ? (row.also_fits as MealSlot[]).filter((slot) => SLOTS.includes(slot)) : [];
  return {
    id: row.id,
    name: row.name,
    slot: row.slot as MealSlot,
    ...(fits.length ? { alsoFits: fits } : {}),
    protein: row.protein as MealProtein,
    recipeServings: servingsOf(row),
    prepMinutes: row.prep_minutes as number,
    calories: row.calories as number,
    proteinG: row.protein_g as number,
    carbs: row.carbs_g as number,
    fat: row.fat_g as number,
    fiber: row.fiber_g as number,
    // The protein column decides, so a forgotten tag can never put meat on a vegetarian's plate.
    tags: [...(vegetarian ? ["vegetarian" as MealTag] : []), ...(tags as MealTag[]).filter((tag) => tag !== "vegetarian")],
    ingredients,
    steps: steps as string[],
    ...(text(row.emoji) ? { emoji: row.emoji } : {}),
    ...(text(row.photo) ? { photo: row.photo } : {}),
    ...(row.active === false ? { retired: true } : {}),
  };
}

export function orderFromRow(row: Row): FastFoodOrder | null {
  if (!text(row.id) || !text(row.chain) || !text(row.item) || !amount(row.calories) || !row.calories || !amount(row.protein_g) || !PROTEINS.includes(row.protein as MealProtein)) return null;
  return {
    id: row.id,
    chain: row.chain,
    order: row.item,
    ...(text(row.customizations) ? { tip: row.customizations } : {}),
    calories: row.calories,
    proteinG: row.protein_g,
    carbs: amount(row.carbs_g) ? row.carbs_g : 0,
    fat: amount(row.fat_g) ? row.fat_g : 0,
    fiber: amount(row.fiber_g) ? row.fiber_g : 0,
    vegetarian: row.vegetarian === true,
    containsPork: row.contains_pork !== false,
    containsSeafood: row.contains_seafood === true,
    protein: row.protein as MealProtein,
    breakfastOnly: row.breakfast_only === true,
    ...(text(row.checked_on) ? { checked: row.checked_on } : {}),
    ...(row.active === false ? { retired: true } : {}),
  };
}

/** Changes whenever the content does. */
function versionOf(library: Omit<Library, "version">): string {
  let hash = 5381;
  const all = JSON.stringify(library);
  for (let i = 0; i < all.length; i++) hash = ((hash * 33) ^ all.charCodeAt(i)) >>> 0;
  return `${library.meals.length}-${library.fastFood.length}-${hash.toString(36)}`;
}

const withVersion = (library: Omit<Library, "version">): Library => ({ version: versionOf(library), ...library });
let bundled: Library | null = null;
/** The copy that ships with the server, used until the tables exist and whenever the database can't answer. */
export const bundledLibrary = (): Library => (bundled ??= withVersion({
  meals: seed.meals as Meal[],
  fastFood: seed.fastFood.map(({ source: _source, ...order }) => order) as FastFoodOrder[],
}));

async function rows(table: "meals" | "fast_food_orders"): Promise<Row[]> {
  const all: Row[] = [];
  // Supabase answers with at most 1,000 rows at a time.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await asServer().from(table).select("*").order("sort").order("id").range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    all.push(...((data ?? []) as Row[]));
    if ((data ?? []).length < 1000) return all;
  }
}

/** Enough of every kind to fill a week. Anything less means a half-finished edit, and the old copy is better. */
const isUsable = (library: Omit<Library, "version">) => {
  const live = library.meals.filter((meal) => !meal.retired);
  return SLOTS.every((slot) => live.filter((meal) => meal.slot === slot).length >= 5) && library.fastFood.some((order) => !order.retired);
};

let cached: { library: Library; until: number } | null = null;
let loading: Promise<Library> | null = null;

/** The current library, and makes it the one that plans, swaps and checks on this server use. */
export async function loadLibrary(now = Date.now()): Promise<Library> {
  if (!cached || cached.until <= now) {
    loading ??= (async () => {
      try {
        const [meals, fastFood] = await Promise.all([rows("meals"), rows("fast_food_orders")]);
        const library = { meals: meals.map(mealFromRow).filter((m) => m !== null), fastFood: fastFood.map(orderFromRow).filter((o) => o !== null) };
        if (!isUsable(library)) throw new Error("the tables are empty or incomplete");
        cached = { library: withVersion(library), until: now + FRESH_MS };
      } catch (error) {
        console.error(`Meal library: using the bundled copy (${error instanceof Error ? error.message : "no answer"})`);
        cached = { library: cached?.library ?? bundledLibrary(), until: now + RETRY_MS };
      }
      return cached.library;
    })().finally(() => { loading = null; });
    await loading;
  }
  const { library } = cached!;
  if (libraryVersion() !== library.version) setLibrary(library);
  return library;
}

/** For tests. */
export function forgetLibrary() {
  cached = null;
}
