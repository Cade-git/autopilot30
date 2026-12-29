import { readCreatorHandle, readRecipeLink } from "../recipeLink";
import type { Aisle, Ingredient, Meal, MealSlot } from "../types";

export const CUSTOM_RECIPE_ID = /^cr-[A-Za-z0-9-]{8,60}$/;
export const PORTION_MULTIPLIERS = [0.75, 1, 1.25, 1.5] as const;
export type PortionMultiplier = (typeof PORTION_MULTIPLIERS)[number];
export const RECIPE_SOURCES = ["photo", "paste", "manual", "video", "link"] as const;
export type RecipeSource = (typeof RECIPE_SOURCES)[number];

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
  /** Set for recipes read from a video link. */
  sourceUrl?: string;
  creatorHandle?: string;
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

/** What a photo, video, or caption was read into. The extra fields are for the review screen. */
export interface RecipeDraft extends ParsedRecipeDraft {
  tags: string[];
  sourceType: "photo" | "video" | "link";
  sourceUrl?: string;
  creatorHandle?: string;
  /** 0 to 1. */
  confidence: number;
  /** For example "amount of olive oil not stated". */
  missingInfo: string[];
  isRecipe: boolean;
}

export interface ParseRecipeResult {
  recipe: ParsedRecipeDraft | RecipeDraft;
  source: "claude" | "gemini" | "text" | "template";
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

const UNIT_ALIASES: [RegExp, string][] = [
  [/^(tablespoons?|tbsp)$/i, "tbsp"],
  [/^(teaspoons?|tsp)$/i, "tsp"],
  [/^(pounds?|lbs?)$/i, "lb"],
  [/^(ounces?|oz)$/i, "oz"],
  [/^(cups?)$/i, "cup"],
  [/^(grams?|g)$/i, "g"],
  [/^(kilograms?|kg)$/i, "kg"],
  [/^(milliliters?|ml)$/i, "ml"],
  [/^(cloves?)$/i, "clove"],
  [/^(slices?)$/i, "slice"],
  [/^(cans?)$/i, "can"],
  [/^(scoops?)$/i, "scoop"],
  [/^(bags?)$/i, "bag"],
  [/^(bottles?)$/i, "bottle"],
  [/^(count|each)$/i, "count"],
];

const UNIT_PATTERN = "tablespoons?|tbsp|teaspoons?|tsp|pounds?|lbs?|ounces?|oz|cups?|grams?|kg|milliliters?|ml|cloves?|slices?|cans?|scoops?|bags?|bottles?|count|each|g";

export function canonicalRecipeUnit(unit: string): string {
  const raw = unit.trim();
  for (const [pattern, canonical] of UNIT_ALIASES) {
    if (pattern.test(raw)) return canonical;
  }
  return raw.toLowerCase() || "count";
}

export interface RecipeMetadata {
  servings?: number;
  prepMinutes?: number;
}

/** Pull servings / prep / cook / yield lines out of pasted recipe text. */
export function parseRecipeMetadataLine(line: string): RecipeMetadata | null {
  const textLine = line.trim();
  if (!textLine) return null;
  const servings = textLine.match(/^(?:servings?|serves|yield)\s*[:\-]?\s*(\d+(?:\.\d+)?)/i)
    ?? textLine.match(/^yield\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*servings?/i);
  if (servings) return { servings: Number(servings[1]) };
  const prep = textLine.match(/^(?:prep(?:\s*time)?|cook(?:\s*time)?|total(?:\s*time)?)\s*[:\-]?\s*(\d+)/i);
  if (prep) return { prepMinutes: Number(prep[1]) };
  if (/^(?:servings?|serves|yield|prep(?:\s*time)?|cook(?:\s*time)?)\b/i.test(textLine)) return {};
  return null;
}

export function parseIngredientLine(line: string): Ingredient | null {
  const cleaned = line.replace(/^[-*•]\s*/, "").replace(/^\d+[.)]\s+/, "").trim();
  if (!cleaned || cleaned.length > 80) return null;
  if (parseRecipeMetadataLine(cleaned)) return null;
  const match = cleaned.match(new RegExp(`^(\\d+(?:\\.\\d+)?|\\d+\\/\\d+)?\\s*(?:(${UNIT_PATTERN})\\b)?\\s*(.+)$`, "i"));
  if (!match) return { name: cleaned, qty: 1, unit: "count", aisle: guessAisle(cleaned) };
  const qtyRaw = match[1];
  let qty = 1;
  if (qtyRaw?.includes("/")) {
    const [a, b] = qtyRaw.split("/").map(Number);
    qty = b ? a / b : 1;
  } else if (qtyRaw) qty = Number(qtyRaw);
  const unit = canonicalRecipeUnit(match[2] ?? "count");
  const name = (match[3] ?? cleaned).trim();
  if (!name) return null;
  return { name: name.slice(0, 60), qty: Number.isFinite(qty) && qty > 0 ? qty : 1, unit: unit.slice(0, 12) || "count", aisle: guessAisle(name) };
}

interface MacroDensity {
  match: RegExp;
  gramsEach?: number;
  calories: number;
  proteinG: number;
  carbs: number;
  fat: number;
  fiber: number;
}

/** Rough per-100 g (or per item when gramsEach is set) densities for fallback estimates. */
const MACRO_DENSITY: MacroDensity[] = [
  { match: /ground turkey|turkey/, calories: 170, proteinG: 21, carbs: 0, fat: 9, fiber: 0 },
  { match: /chicken breast|chicken/, calories: 165, proteinG: 31, carbs: 0, fat: 3.6, fiber: 0 },
  { match: /salmon/, calories: 208, proteinG: 20, carbs: 0, fat: 13, fiber: 0 },
  { match: /ground beef|beef/, calories: 250, proteinG: 26, carbs: 0, fat: 15, fiber: 0 },
  { match: /egg/, gramsEach: 50, calories: 143, proteinG: 13, carbs: 1, fat: 10, fiber: 0 },
  { match: /greek yogurt|yogurt/, calories: 59, proteinG: 10, carbs: 3.6, fat: 0.4, fiber: 0 },
  { match: /oats/, calories: 389, proteinG: 17, carbs: 66, fat: 7, fiber: 11 },
  { match: /rice/, calories: 130, proteinG: 2.7, carbs: 28, fat: 0.3, fiber: 0.4 },
  { match: /banana/, gramsEach: 118, calories: 89, proteinG: 1.1, carbs: 23, fat: 0.3, fiber: 2.6 },
  { match: /avocado/, gramsEach: 150, calories: 160, proteinG: 2, carbs: 8.5, fat: 15, fiber: 6.7 },
  { match: /peanut butter/, calories: 588, proteinG: 25, carbs: 20, fat: 50, fiber: 6 },
  { match: /olive oil|oil/, calories: 884, proteinG: 0, carbs: 0, fat: 100, fiber: 0 },
  { match: /butter/, calories: 717, proteinG: 0.9, carbs: 0.1, fat: 81, fiber: 0 },
  { match: /milk/, calories: 42, proteinG: 3.4, carbs: 5, fat: 1, fiber: 0 },
  { match: /cheese/, calories: 402, proteinG: 25, carbs: 1.3, fat: 33, fiber: 0 },
  { match: /bread/, gramsEach: 30, calories: 247, proteinG: 13, carbs: 41, fat: 3.4, fiber: 7 },
  { match: /broccoli/, calories: 35, proteinG: 2.4, carbs: 7, fat: 0.4, fiber: 3.3 },
  { match: /black beans|beans/, calories: 132, proteinG: 8.9, carbs: 24, fat: 0.5, fiber: 8.7 },
  { match: /potato/, calories: 87, proteinG: 1.9, carbs: 20, fat: 0.1, fiber: 1.8 },
  { match: /onion/, gramsEach: 110, calories: 40, proteinG: 1.1, carbs: 9, fat: 0.1, fiber: 1.7 },
  { match: /garlic/, gramsEach: 3, calories: 149, proteinG: 6.4, carbs: 33, fat: 0.5, fiber: 2.1 },
  { match: /pasta|noodle/, calories: 131, proteinG: 5, carbs: 25, fat: 1.1, fiber: 1.8 },
  { match: /protein powder|whey|protein shake/, calories: 400, proteinG: 80, carbs: 8, fat: 6, fiber: 2 },
  { match: /chocolate|nutella/, calories: 546, proteinG: 5, carbs: 60, fat: 31, fiber: 7 },
];

function gramsForIngredient(ingredient: Ingredient, density: MacroDensity): number {
  const qty = ingredient.qty > 0 ? ingredient.qty : 1;
  const unit = canonicalRecipeUnit(ingredient.unit);
  if (unit === "g") return qty;
  if (unit === "kg") return qty * 1000;
  if (unit === "oz") return qty * 28.35;
  if (unit === "lb") return qty * 453.6;
  if (unit === "ml") return qty;
  if (unit === "cup") return qty * 240;
  if (unit === "tbsp") return qty * 15;
  if (unit === "tsp") return qty * 5;
  if (unit === "clove") return qty * 3;
  if (unit === "slice") return qty * (density.gramsEach ?? 30);
  if (unit === "can") return qty * 240;
  if (unit === "scoop") return qty * 30;
  return qty * (density.gramsEach ?? 100);
}

export interface EstimatedMacros {
  calories: number;
  proteinG: number;
  carbs: number;
  fat: number;
  fiber: number;
}

/** Estimate per-serving macros from recognized ingredients. Returns null when nothing matches. */
export function estimateRecipeMacros(ingredients: readonly Ingredient[], servings = 1): EstimatedMacros | null {
  const totals = { calories: 0, proteinG: 0, carbs: 0, fat: 0, fiber: 0 };
  let matched = 0;
  for (const ingredient of ingredients) {
    const density = MACRO_DENSITY.find((row) => row.match.test(ingredient.name.toLowerCase()));
    if (!density) continue;
    matched += 1;
    const grams = gramsForIngredient(ingredient, density);
    const factor = grams / 100;
    totals.calories += density.calories * factor;
    totals.proteinG += density.proteinG * factor;
    totals.carbs += density.carbs * factor;
    totals.fat += density.fat * factor;
    totals.fiber += density.fiber * factor;
  }
  if (!matched) return null;
  const denom = servings > 0 ? servings : 1;
  return {
    calories: Math.max(20, Math.round(totals.calories / denom)),
    proteinG: Math.max(0, Math.round(totals.proteinG / denom)),
    carbs: Math.max(0, Math.round(totals.carbs / denom)),
    fat: Math.max(0, Math.round(totals.fat / denom)),
    fiber: Math.max(0, Math.round(totals.fiber / denom)),
  };
}

export const ESTIMATED_MACROS_NOTE = "Estimated macros — confirm or adjust before saving";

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
  let servings = 1;
  let prepMinutes: number | null = null;
  let cookMinutes: number | null = null;
  const servingsHit = textBlock.match(/(?:servings?|serves)\s*[:\-]?\s*(\d+(?:\.\d+)?)/i)
    ?? textBlock.match(/yield\s*[:\-]?\s*(\d+(?:\.\d+)?)/i);
  if (servingsHit) servings = Number(servingsHit[1]);
  const prepHit = textBlock.match(/prep(?:\s*time)?\s*[:\-]?\s*(\d+)/i);
  const cookHit = textBlock.match(/cook(?:\s*time)?\s*[:\-]?\s*(\d+)/i);
  if (prepHit) prepMinutes = Number(prepHit[1]);
  if (cookHit) cookMinutes = Number(cookHit[1]);
  const ingredients: Ingredient[] = [];
  const steps: string[] = [];
  let mode: "unknown" | "ingredients" | "steps" = "unknown";
  for (const line of lines.slice(1)) {
    const metadata = parseRecipeMetadataLine(line);
    if (metadata) {
      if (metadata.servings) servings = metadata.servings;
      if (metadata.prepMinutes && /prep/i.test(line)) prepMinutes = metadata.prepMinutes;
      if (metadata.prepMinutes && /cook/i.test(line)) cookMinutes = metadata.prepMinutes;
      continue;
    }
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
  const parsedIngredients = ingredients.length ? ingredients.slice(0, 24) : draft.ingredients;
  const labeledCalories = extractMacro(textBlock, ["calories", "kcal"]);
  const estimated = labeledCalories === null ? estimateRecipeMacros(parsedIngredients, servings) : null;
  const totalPrep = (prepMinutes ?? 0) + (cookMinutes ?? 0);
  return normalizeDraft({
    ...draft,
    title,
    servings,
    prepMinutes: totalPrep > 0 ? totalPrep : (prepMinutes ?? 20),
    calories: labeledCalories ?? estimated?.calories ?? draft.calories,
    proteinG: extractMacro(textBlock, ["protein"]) ?? estimated?.proteinG ?? draft.proteinG,
    carbs: extractMacro(textBlock, ["carbs?", "carbohydrates?"]) ?? estimated?.carbs ?? draft.carbs,
    fat: extractMacro(textBlock, ["fat"]) ?? estimated?.fat ?? draft.fat,
    fiber: extractMacro(textBlock, ["fiber", "fibre"]) ?? estimated?.fiber ?? draft.fiber,
    ingredients: parsedIngredients,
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
        // "quantity" is what the AI schema calls it; 1,000 leaves room for grams.
        return [{ name, qty: num(row.qty ?? row.quantity, 1, 0.05, 1000), unit: text(row.unit, 12) || "count", aisle }];
      }).slice(0, 24)
    : fallback.ingredients;
  // The AI schema nests macros and splits prep from cook time. Older drafts are flat.
  const macros = isRecord(src.macrosPerServing) ? src.macrosPerServing : src;
  const cook = num(src.cookMinutes, 0, 0, 180);
  const steps = Array.isArray(src.steps)
    ? src.steps.map((s) => text(s, 240)).filter(Boolean).slice(0, 16)
    : fallback.steps;
  return {
    title: text(src.title ?? src.name, 80) || fallback.title,
    slot,
    servings: num(src.servings, 1, 0.25, 12),
    prepMinutes: int(num(src.prepMinutes ?? src.prep_minutes, cook ? 0 : 20, 0, 180) + cook, 20, 1, 180),
    calories: int(macros.calories, fallback.calories, 20, 2500),
    proteinG: int(macros.proteinG ?? macros.protein_g ?? macros.protein, fallback.proteinG, 0, 250),
    carbs: int(macros.carbs ?? macros.carbs_g, fallback.carbs, 0, 400),
    fat: int(macros.fat ?? macros.fat_g, fallback.fat, 0, 200),
    fiber: int(macros.fiber ?? macros.fiber_g, fallback.fiber, 0, 80),
    ingredients: ingredients.length ? ingredients : fallback.ingredients,
    steps: steps.length ? steps : fallback.steps,
  };
}

const strings = (v: unknown, max: number, count: number) =>
  Array.isArray(v) ? v.map((s) => text(s, max)).filter(Boolean).slice(0, count) : [];

/** The same clean-up for an AI answer, keeping what the review screen shows. */
export function normalizeRecipeDraft(input: unknown, from: Pick<RecipeDraft, "sourceType" | "sourceUrl" | "creatorHandle">): RecipeDraft {
  const src = isRecord(input) ? input : {};
  const base = normalizeDraft(src);
  const rows = Array.isArray(src.ingredients) ? src.ingredients.filter(isRecord) : [];
  const missingInfo = strings(src.missingInfo, 120, 12);
  for (const row of rows) {
    const name = text(row.name, 60);
    if (!name || row.quantity !== null || missingInfo.some((m) => m.toLowerCase().includes(name.toLowerCase()))) continue;
    if (missingInfo.length < 24) missingInfo.push(`amount of ${name} not stated`);
  }
  if (!strings(src.steps, 240, 1).length) missingInfo.push("steps not stated");
  // No usable estimate from the model: use the same table as pasted recipes.
  const macros = isRecord(src.macrosPerServing) ? src.macrosPerServing : {};
  const estimate = num(macros.calories, 0, 0, 2500) > 0 ? null : estimateRecipeMacros(base.ingredients, base.servings);
  return {
    ...base,
    ...(estimate ?? {}),
    tags: strings(src.tags, 24, 8),
    sourceType: from.sourceType,
    ...(from.sourceUrl ? { sourceUrl: from.sourceUrl } : {}),
    ...recipeCredit(from.creatorHandle ?? src.creatorHandle),
    confidence: num(src.confidence, 0.5, 0, 1),
    missingInfo,
    isRecipe: src.isRecipe === true && rows.some((row) => text(row.name, 60)),
  };
}

const recipeCredit = (raw: unknown): { creatorHandle?: string } => {
  const creatorHandle = readCreatorHandle(raw);
  return creatorHandle ? { creatorHandle } : {};
};

const isRecipeSource = (v: unknown): v is RecipeSource => RECIPE_SOURCES.includes(v as RecipeSource);

export function isCustomRecipe(v: unknown): v is CustomRecipe {
  if (!isRecord(v) || !isCustomRecipeId(v.id)) return false;
  const draft = normalizeDraft(v);
  return (
    draft.title.length > 0 &&
    RECIPE_SLOTS.includes(v.slot as MealSlot) &&
    isRecipeSource(v.source) &&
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
    const source: RecipeSource = isRecipeSource(row.source) ? row.source : "manual";
    // Only links we accept for import are kept, so a saved recipe can never carry a harmful address.
    const sourceUrl = readRecipeLink(row.sourceUrl)?.url;
    const portionMultiplier = PORTION_MULTIPLIERS.includes(row.portionMultiplier as PortionMultiplier)
      ? (row.portionMultiplier as PortionMultiplier)
      : 1;
    const createdAt = typeof row.createdAt === "string" ? row.createdAt : new Date().toISOString();
    const updatedAt = typeof row.updatedAt === "string" ? row.updatedAt : createdAt;
    seen.add(row.id);
    out.push({
      id: row.id, ...draft, source, portionMultiplier,
      ...(sourceUrl ? { sourceUrl } : {}), ...recipeCredit(row.creatorHandle),
      createdAt, updatedAt,
    });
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
  // A recipe lists what the whole dish needs; a plan meal lists one person's share of it.
  const share = scale / (recipe.servings > 0 ? recipe.servings : 1);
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
    ingredients: recipe.ingredients.map((ing) => ({ ...ing, qty: Math.max(0.01, Math.round(ing.qty * share * 100) / 100) })),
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

/** "1.25 servings fits your lunch". */
export function portionFitText(multiplier: PortionMultiplier, slot: MealSlot): string {
  return `${multiplier} serving${multiplier === 1 ? "" : "s"} fits your ${slot}`;
}

export function formatMultiplier(multiplier: number): string {
  return `${multiplier.toFixed(2).replace(/0$/, "").replace(/\.0$/, "")}x`;
}

/**
 * What we ask every AI provider for. Each field is required and "unknown" is null, because a provider may skip an
 * optional field. No minimum or maximum: not every provider accepts them, and the clean-up above sets the bounds.
 */
export const RECIPE_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "isRecipe", "title", "slot", "servings", "ingredients", "steps", "prepMinutes", "cookMinutes",
    "macrosPerServing", "tags", "creatorHandle", "confidence", "missingInfo",
  ],
  properties: {
    isRecipe: { type: "boolean", description: "False when the content does not show or describe how to make a dish." },
    title: { type: "string" },
    slot: { type: "string", enum: ["breakfast", "lunch", "dinner", "snack"] },
    servings: { type: "number", description: "How many servings the full ingredient list makes." },
    ingredients: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "quantity", "unit", "note", "aisle"],
        properties: {
          name: { type: "string" },
          quantity: { type: ["number", "null"], description: "Amount for the whole recipe. Null when it is not stated." },
          unit: { type: "string", description: "g, kg, oz, lb, ml, cup, tbsp, tsp, clove, slice, can, scoop, or count" },
          note: { type: ["string", "null"], description: "For example: diced, or to taste." },
          aisle: { type: "string", enum: ["meat_deli", "dairy_eggs", "produce", "pantry_frozen"] },
        },
      },
    },
    steps: { type: "array", items: { type: "string" } },
    prepMinutes: { type: ["number", "null"] },
    cookMinutes: { type: ["number", "null"] },
    macrosPerServing: {
      type: "object",
      additionalProperties: false,
      required: ["calories", "protein_g", "carbs_g", "fat_g", "fiber_g"],
      properties: {
        calories: { type: "number" },
        protein_g: { type: "number" },
        carbs_g: { type: "number" },
        fat_g: { type: "number" },
        fiber_g: { type: "number" },
      },
    },
    tags: { type: "array", items: { type: "string" } },
    creatorHandle: { type: ["string", "null"], description: "The creator's @handle, only when it is shown, spoken, or written." },
    confidence: { type: "number", description: "0 to 1: how sure you are that the recipe is right and complete." },
    missingInfo: { type: "array", items: { type: "string" }, description: "What was not stated, such as: amount of olive oil not stated." },
  },
} as const;
