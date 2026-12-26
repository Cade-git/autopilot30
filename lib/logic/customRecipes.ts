import type { Aisle, Ingredient, Meal, MealSlot } from "../types";

export const CUSTOM_RECIPE_ID = /^cr-[A-Za-z0-9-]{8,60}$/;
export const PORTION_MULTIPLIERS = [0.75, 1, 1.25, 1.5] as const;
export type PortionMultiplier = (typeof PORTION_MULTIPLIERS)[number];
export type RecipeSource = "photo" | "paste" | "manual";

export const RECIPE_SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];
export const MAX_CUSTOM_RECIPES = 40;

const AISLES: Aisle[] = ["meat_deli", "dairy_eggs", "produce", "pantry_frozen"];
const SLOT_SHARE: Record<MealSlot, number> = { breakfast: 0.25, lunch: 0.3, dinner: 0.3, snack: 0.15 };

export interface CustomRecipe {
  id: string;
  title: string;
  slot: MealSlot;
  servings: number;
  prepMinutes: number;
  calories: number;
  proteinG: number;
  carbs: number;
  fat: number;
  fiber: number;
  ingredients: Ingredient[];
  steps: string[];
  source: RecipeSource;
  portionMultiplier: PortionMultiplier;
  createdAt: string;
  updatedAt: string;
}

export interface ParsedRecipeDraft {
  title: string;
  slot: MealSlot;
  servings: number;
  prepMinutes: number;
  calories: number;
  proteinG: number;
  carbs: number;
  fat: number;
  fiber: number;
  ingredients: Ingredient[];
  steps: string[];
}

export interface ParseRecipeResult {
  recipe: ParsedRecipeDraft;
  source: "gemini" | "text" | "template";
  note?: string;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback: number, min: number, max: number) => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};
const int = (v: unknown, fallback: number, min: number, max: number) => Math.round(num(v, fallback, min, max));
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export const isCustomRecipeId = (id: unknown): id is string => typeof id === "string" && CUSTOM_RECIPE_ID.test(id);

export function newCustomRecipeId(): string {
  const raw = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `cr-${raw}`.slice(0, 63);
}

export function emptyRecipeDraft(slot: MealSlot = "dinner"): ParsedRecipeDraft {
  return {
    title: "Custom recipe",
    slot,
    servings: 1,
    prepMinutes: 20,
    calories: 400,
    proteinG: 30,
    carbs: 30,
    fat: 12,
    fiber: 5,
    ingredients: [{ name: "Main ingredient", qty: 1, unit: "count", aisle: "pantry_frozen" }],
    steps: ["Prepare the ingredients.", "Cook and serve."],
  };
}

export function guessAisle(name: string): Aisle {
  const n = name.toLowerCase();
  if (/(chicken|turkey|beef|pork|steak|salmon|tuna|shrimp|fish|sausage|bacon|ham|deli)/.test(n)) return "meat_deli";
  if (/(milk|yogurt|cheese|egg|butter|cream|cottage)/.test(n)) return "dairy_eggs";
  if (/(lettuce|spinach|tomato|onion|pepper|berry|berries|banana|apple|avocado|broccoli|carrot|potato|herb|cilantro|garlic|lemon|lime|cucumber|zucchini)/.test(n)) return "produce";
  return "pantry_frozen";
}

function parseIngredientLine(line: string): Ingredient | null {
  const cleaned = line.replace(/^[-*•\d.)\s]+/, "").trim();
  if (!cleaned || cleaned.length > 80) return null;
  const match = cleaned.match(/^(\d+(?:\.\d+)?|\d+\/\d+)?\s*(oz|cup|cups|tbsp|tsp|scoop|scoops|can|cans|bag|bags|bottle|count)?\s*(.+)$/i);
  if (!match) return { name: cleaned, qty: 1, unit: "count", aisle: guessAisle(cleaned) };
  const qtyRaw = match[1];
  let qty = 1;
  if (qtyRaw?.includes("/")) {
    const [a, b] = qtyRaw.split("/").map(Number);
    qty = b ? a / b : 1;
  } else if (qtyRaw) qty = Number(qtyRaw);
  const unitRaw = (match[2] ?? "count").toLowerCase().replace(/s$/, "");
  const unit = unitRaw === "cup" || unitRaw === "can" || unitRaw === "bag" || unitRaw === "scoop" ? unitRaw : unitRaw || "count";
  const name = (match[3] ?? cleaned).trim();
  if (!name) return null;
  return { name: name.slice(0, 60), qty: Number.isFinite(qty) && qty > 0 ? qty : 1, unit: unit.slice(0, 12) || "count", aisle: guessAisle(name) };
}

function extractMacro(textBlock: string, labels: string[]): number | null {
  for (const label of labels) {
    const re = new RegExp(`${label}\\s*[:\\-]?\\s*(\\d+(?:\\.\\d+)?)`, "i");
    const hit = textBlock.match(re);
    if (hit) return Number(hit[1]);
  }
  return null;
}

function detectSlot(textBlock: string): MealSlot {
  const t = textBlock.toLowerCase();
  if (/\bbreakfast\b/.test(t)) return "breakfast";
  if (/\blunch\b/.test(t)) return "lunch";
  if (/\bsnack\b/.test(t)) return "snack";
  if (/\bdinner\b/.test(t)) return "dinner";
  return "dinner";
}

/** Fast deterministic parser for pasted recipe text. Always returns an editable draft. */
export function parseRecipeText(raw: string): ParsedRecipeDraft {
  const textBlock = raw.replace(/\r/g, "").trim();
  if (!textBlock) return emptyRecipeDraft();
  const lines = textBlock.split("\n").map((l) => l.trim()).filter(Boolean);
  const title = (lines[0] ?? "Custom recipe").replace(/^#+\s*/, "").slice(0, 80) || "Custom recipe";
  const servingsHit = textBlock.match(/servings?\s*[:\-]?\s*(\d+)/i);
  const prepHit = textBlock.match(/(?:prep(?:\s*time)?|minutes?|mins?)\s*[:\-]?\s*(\d+)/i);
  const ingredients: Ingredient[] = [];
  const steps: string[] = [];
  let mode: "unknown" | "ingredients" | "steps" = "unknown";
  for (const line of lines.slice(1)) {
    if (/^(ingredients?)\b/i.test(line)) {
      mode = "ingredients";
      continue;
    }
    if (/^(instructions?|steps?|directions?|method)\b/i.test(line)) {
      mode = "steps";
      continue;
    }
    if (mode === "steps" || /^\d+[.)]\s+/.test(line)) {
      const step = line.replace(/^\d+[.)]\s+/, "").trim();
      if (step) steps.push(step.slice(0, 240));
      mode = "steps";
      continue;
    }
    const ingredient = parseIngredientLine(line);
    if (ingredient && (mode === "ingredients" || mode === "unknown")) ingredients.push(ingredient);
  }
  const draft = emptyRecipeDraft(detectSlot(textBlock));
  return normalizeDraft({
    ...draft,
    title,
    servings: servingsHit ? Number(servingsHit[1]) : 1,
    prepMinutes: prepHit ? Number(prepHit[1]) : 20,
    calories: extractMacro(textBlock, ["calories", "kcal"]) ?? draft.calories,
    proteinG: extractMacro(textBlock, ["protein"]) ?? draft.proteinG,
    carbs: extractMacro(textBlock, ["carbs?", "carbohydrates?"]) ?? draft.carbs,
    fat: extractMacro(textBlock, ["fat"]) ?? draft.fat,
    fiber: extractMacro(textBlock, ["fiber", "fibre"]) ?? draft.fiber,
    ingredients: ingredients.length ? ingredients.slice(0, 24) : draft.ingredients,
    steps: steps.length ? steps.slice(0, 16) : draft.steps,
  });
}

export function normalizeDraft(input: unknown): ParsedRecipeDraft {
  const src = isRecord(input) ? input : {};
  const fallback = emptyRecipeDraft();
  const slot = RECIPE_SLOTS.includes(src.slot as MealSlot) ? (src.slot as MealSlot) : fallback.slot;
  const ingredients = Array.isArray(src.ingredients)
    ? src.ingredients.flatMap((row) => {
        if (typeof row === "string") {
          const parsed = parseIngredientLine(row);
          return parsed ? [parsed] : [];
        }
        if (!isRecord(row)) return [];
        const name = text(row.name, 60);
        if (!name) return [];
        const aisle = AISLES.includes(row.aisle as Aisle) ? (row.aisle as Aisle) : guessAisle(name);
        return [{ name, qty: num(row.qty, 1, 0.05, 100), unit: text(row.unit, 12) || "count", aisle }];
      }).slice(0, 24)
    : fallback.ingredients;
  const steps = Array.isArray(src.steps)
    ? src.steps.map((s) => text(s, 240)).filter(Boolean).slice(0, 16)
    : fallback.steps;
  return {
    title: text(src.title ?? src.name, 80) || fallback.title,
    slot,
    servings: num(src.servings, 1, 0.25, 12),
    prepMinutes: int(src.prepMinutes ?? src.prep_minutes, 20, 1, 180),
    calories: int(src.calories, fallback.calories, 20, 2500),
    proteinG: int(src.proteinG ?? src.protein_g ?? src.protein, fallback.proteinG, 0, 250),
    carbs: int(src.carbs, fallback.carbs, 0, 400),
    fat: int(src.fat, fallback.fat, 0, 200),
    fiber: int(src.fiber, fallback.fiber, 0, 80),
    ingredients: ingredients.length ? ingredients : fallback.ingredients,
    steps: steps.length ? steps : fallback.steps,
  };
}

export function isCustomRecipe(v: unknown): v is CustomRecipe {
  if (!isRecord(v) || !isCustomRecipeId(v.id)) return false;
  const draft = normalizeDraft(v);
  return (
    draft.title.length > 0 &&
    RECIPE_SLOTS.includes(v.slot as MealSlot) &&
    (v.source === "photo" || v.source === "paste" || v.source === "manual") &&
    PORTION_MULTIPLIERS.includes(v.portionMultiplier as PortionMultiplier) &&
    typeof v.createdAt === "string" &&
    typeof v.updatedAt === "string"
  );
}

export function normalizeCustomRecipes(v: unknown): CustomRecipe[] {
  if (!Array.isArray(v)) return [];
  const out: CustomRecipe[] = [];
  const seen = new Set<string>();
  for (const row of v) {
    if (!isRecord(row) || !isCustomRecipeId(row.id) || seen.has(row.id)) continue;
    const draft = normalizeDraft(row);
    const source: RecipeSource = row.source === "photo" || row.source === "paste" || row.source === "manual" ? row.source : "manual";
    const portionMultiplier = PORTION_MULTIPLIERS.includes(row.portionMultiplier as PortionMultiplier)
      ? (row.portionMultiplier as PortionMultiplier)
      : 1;
    const createdAt = typeof row.createdAt === "string" ? row.createdAt : new Date().toISOString();
    const updatedAt = typeof row.updatedAt === "string" ? row.updatedAt : createdAt;
    seen.add(row.id);
    out.push({ id: row.id, ...draft, source, portionMultiplier, createdAt, updatedAt });
    if (out.length >= MAX_CUSTOM_RECIPES) break;
  }
  return out;
}

export function isCustomRecipeList(v: unknown): boolean {
  if (v === undefined) return true;
  if (!Array.isArray(v) || v.length > MAX_CUSTOM_RECIPES) return false;
  return v.every(isCustomRecipe) && new Set(v.map((r) => (r as CustomRecipe).id)).size === v.length;
}

/** Scale a saved recipe into a first-class plan meal using its recommended portion. */
export function customRecipeToMeal(recipe: CustomRecipe): Meal {
  const scale = recipe.portionMultiplier || 1;
  return {
    id: recipe.id,
    name: recipe.title,
    slot: recipe.slot,
    prepMinutes: recipe.prepMinutes,
    calories: Math.max(20, Math.round(recipe.calories * scale)),
    proteinG: Math.max(0, Math.round(recipe.proteinG * scale)),
    carbs: Math.max(0, Math.round(recipe.carbs * scale)),
    fat: Math.max(0, Math.round(recipe.fat * scale)),
    fiber: Math.max(0, Math.round(recipe.fiber * scale)),
    tags: [],
    ingredients: recipe.ingredients.map((ing) => ({ ...ing, qty: Math.round(ing.qty * scale * 100) / 100 })),
    steps: recipe.steps,
    emoji: "📝",
  };
}

export function customRecipesToMeals(recipes: readonly CustomRecipe[] | undefined): Meal[] {
  return normalizeCustomRecipes(recipes ?? []).map(customRecipeToMeal);
}

/**
 * Pick 0.75x / 1.0x / 1.25x / 1.5x so the recipe lands near this slot's share of the
 * daily calorie target while helping the 0.85 g/lb protein floor.
 */
export function recommendPortionMultiplier(
  recipe: Pick<ParsedRecipeDraft, "slot" | "calories" | "proteinG">,
  calorieTarget: number,
  proteinFloorG: number,
): PortionMultiplier {
  const share = SLOT_SHARE[recipe.slot] ?? 0.3;
  const targetKcal = Math.max(120, calorieTarget * share);
  const targetProtein = Math.max(8, proteinFloorG * share);
  const scored = PORTION_MULTIPLIERS.map((multiplier) => {
    const kcal = recipe.calories * multiplier;
    const protein = recipe.proteinG * multiplier;
    const calorieGap = Math.abs(kcal - targetKcal) / targetKcal;
    const proteinGap = protein >= targetProtein ? 0 : (targetProtein - protein) / targetProtein;
    return { multiplier, score: calorieGap + proteinGap * 0.65 };
  }).sort((a, b) => a.score - b.score || Math.abs(a.multiplier - 1) - Math.abs(b.multiplier - 1));
  return scored[0]?.multiplier ?? 1;
}

export function formatMultiplier(multiplier: number): string {
  return `${multiplier.toFixed(2).replace(/0$/, "").replace(/\.0$/, "")}x`;
}

export const RECIPE_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "slot", "servings", "prepMinutes", "calories", "proteinG", "carbs", "fat", "fiber", "ingredients", "steps"],
  properties: {
    title: { type: "string" },
    slot: { type: "string", enum: ["breakfast", "lunch", "dinner", "snack"] },
    servings: { type: "number" },
    prepMinutes: { type: "number" },
    calories: { type: "number" },
    proteinG: { type: "number" },
    carbs: { type: "number" },
    fat: { type: "number" },
    fiber: { type: "number" },
    ingredients: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "qty", "unit"],
        properties: {
          name: { type: "string" },
          qty: { type: "number" },
          unit: { type: "string" },
          aisle: { type: "string", enum: ["meat_deli", "dairy_eggs", "produce", "pantry_frozen"] },
        },
      },
    },
    steps: { type: "array", items: { type: "string" } },
  },
} as const;
