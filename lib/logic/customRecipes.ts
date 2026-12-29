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
  /** True when servings were estimated because the paste had no Serves/Yield line. */
  servingsEstimated?: boolean;
  /** Human-readable review flags. Uncertain parses stay editable instead of saving silently. */
  reviewNotes?: string[];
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
export function hasExplicitServings(text: string): boolean {
  return /(?:servings?|serves|makes|yield)\s*[:\-]?\s*\d+/i.test(text);
}

export function markEstimatedServings(recipe: ParsedRecipeDraft, sourceText = ""): ParsedRecipeDraft {
  if (hasExplicitServings(sourceText)) return { ...recipe, servingsEstimated: false };
  const reviewNotes = [...(recipe.reviewNotes ?? [])];
  if (!reviewNotes.includes(ESTIMATED_SERVINGS_NOTE)) reviewNotes.push(ESTIMATED_SERVINGS_NOTE);
  return { ...recipe, servingsEstimated: true, reviewNotes };
}

export function parseRecipeMetadataLine(line: string): RecipeMetadata | null {
  const textLine = line.trim();
  if (!textLine) return null;
  const servings = textLine.match(/^(?:servings?|serves|makes|yield)\s*[:\-]?\s*(\d+(?:\.\d+)?)/i)
    ?? textLine.match(/^(?:yield|makes)\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*servings?/i)
    ?? textLine.match(/\b(?:serves|servings?|makes|yield)\s*[:\-]?\s*(\d+(?:\.\d+)?)/i);
  if (servings) return { servings: Number(servings[1]) };
  const prep = textLine.match(/^(?:prep(?:\s*time)?|cook(?:\s*time)?|total(?:\s*time)?)\s*[:\-]?\s*(\d+)/i);
  if (prep) return { prepMinutes: Number(prep[1]) };
  if (/^(?:servings?|serves|makes|yield|prep(?:\s*time)?|cook(?:\s*time)?)\b/i.test(textLine)) return {};
  return null;
}

const COOK_VERB = /^(?:brown|add|stir|cook|bake|simmer|saute|sauté|mix|heat|pour|combine|season|serve|preheat|roast|grill|boil|whisk|chop|dice|slice|place|put|reduce|cover|let|remove|transfer|drain|rinse|set|melt|spread|toss|fold|knead|marinate|assemble|layer|top|garnish|bring|return|continue|cook)\b/i;
const STEP_HEADING = /^(?:instructions?|steps?|directions?|method)\b/i;

/** Sentence-like cooking lines belong in Steps, not the ingredient list. */
export function looksLikeRecipeInstruction(line: string): boolean {
  const cleaned = line.replace(/^[-*•]\s*/, "").replace(/^\d+[.)]\s+/, "").trim();
  if (!cleaned) return false;
  if (STEP_HEADING.test(cleaned)) return true;
  const words = cleaned.split(/\s+/).filter(Boolean);
  // Short food names such as "Brown rice" start with a cook verb but are still ingredients.
  if (COOK_VERB.test(cleaned) && (words.length >= 3 || /[.!?]/.test(cleaned) || /\d/.test(cleaned))) return true;
  if (/[.!?]$/.test(cleaned) && words.length >= 5) return true;
  if (cleaned.length >= 48 && words.length >= 6) return true;
  if ((cleaned.match(/[.!?](?:\s|$)/g) ?? []).length >= 2) return true;
  return false;
}

/** Review-sheet line: "1 onion", not "1 count onion". */
export function formatRecipeIngredient(ingredient: Pick<Ingredient, "qty" | "unit" | "name">): string {
  const unit = canonicalRecipeUnit(ingredient.unit);
  if (!unit || unit === "count") return `${ingredient.qty} ${ingredient.name}`.trim();
  return `${ingredient.qty} ${unit} ${ingredient.name}`.trim();
}

export function parseRecipeIngredientDraftLine(line: string): Ingredient | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  return parseIngredientLine(trimmed);
}

const VULGAR_FRACTIONS: Record<string, number> = {
  "¼": 0.25,
  "½": 0.5,
  "¾": 0.75,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "⅛": 0.125,
  "⅜": 0.375,
  "⅝": 0.625,
  "⅞": 0.875,
};
const VULGAR_CLASS = "¼½¾⅓⅔⅛⅜⅝⅞";

/** Mixed numbers, slash fractions, and unicode vulgar fractions at the start of a line. */
export function parseQuantityPrefix(text: string): { qty: number; rest: string } | null {
  const mixedUnicode = text.match(new RegExp(`^(\\d+)\\s*([${VULGAR_CLASS}])\\s*(.*)$`));
  if (mixedUnicode) return { qty: Number(mixedUnicode[1]) + VULGAR_FRACTIONS[mixedUnicode[2]], rest: mixedUnicode[3] };
  const unicode = text.match(new RegExp(`^([${VULGAR_CLASS}])\\s*(.*)$`));
  if (unicode) return { qty: VULGAR_FRACTIONS[unicode[1]], rest: unicode[2] };
  const mixed = text.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)\s*(.*)$/);
  if (mixed && Number(mixed[3])) return { qty: Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]), rest: mixed[4] };
  const slash = text.match(/^(\d+)\s*\/\s*(\d+)\s*(.*)$/);
  if (slash && Number(slash[2])) return { qty: Number(slash[1]) / Number(slash[2]), rest: slash[3] };
  const decimal = text.match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
  if (decimal) return { qty: Number(decimal[1]), rest: decimal[2] };
  return null;
}

export function parseIngredientLine(line: string): Ingredient | null {
  const cleaned = line.replace(/^[-*•]\s*/, "").replace(/^\d+[.)]\s+/, "").trim();
  if (!cleaned || cleaned.length > 80) return null;
  if (parseRecipeMetadataLine(cleaned)) return null;
  if (looksLikeRecipeInstruction(cleaned)) return null;
  const quantity = parseQuantityPrefix(cleaned);
  const rest = (quantity?.rest ?? cleaned).trim();
  const unitMatch = rest.match(new RegExp(`^(${UNIT_PATTERN})\\b\\s*(.*)$`, "i"));
  const unit = canonicalRecipeUnit(unitMatch?.[1] ?? "count");
  const name = (unitMatch ? unitMatch[2] : rest).trim() || cleaned;
  if (!name) return null;
  if (looksLikeRecipeInstruction(name)) return null;
  const qty = quantity?.qty ?? 1;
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
  { match: /tomato/, calories: 18, proteinG: 0.9, carbs: 3.9, fat: 0.2, fiber: 1.2 },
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
export const ESTIMATED_SERVINGS_NOTE = "Servings were estimated from the pot size — confirm before saving";

const POT_TITLE = /\b(chili|soup|stew|curry|chowder|casserole|bake|pot)\b/i;

/** When the paste has no Serves/Yield line, pick a serving count that keeps per-serving kcal realistic. */
export function estimateServingsFromTotals(
  totalCalories: number,
  ingredients: readonly Ingredient[],
  title = "",
): number {
  const raw = totalCalories > 0 ? Math.round(totalCalories / 500) : 1;
  let servings = Math.min(8, Math.max(1, raw || 1));
  const cans = ingredients.filter((row) => canonicalRecipeUnit(row.unit) === "can").length;
  const heavyProtein = ingredients.some((row) => canonicalRecipeUnit(row.unit) === "lb" && row.qty >= 1);
  const pot = POT_TITLE.test(title) || cans >= 2 || (heavyProtein && ingredients.length >= 3);
  if (pot && totalCalories >= 900) servings = Math.max(servings, 4);
  return servings;
}

function splitInstructionLine(line: string): string[] {
  const cleaned = line.replace(/^\d+[.)]\s+/, "").trim();
  if (!cleaned) return [];
  const sentences = cleaned.split(/(?<=[.!?])\s+/).map((part) => part.trim()).filter(Boolean);
  return (sentences.length > 1 ? sentences : [cleaned]).map((step) => step.slice(0, 240));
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
  let servings = 1;
  let servingsDetected = false;
  let prepMinutes: number | null = null;
  let cookMinutes: number | null = null;
  const servingsHit = textBlock.match(/(?:servings?|serves|makes)\s*[:\-]?\s*(\d+(?:\.\d+)?)/i)
    ?? textBlock.match(/yield\s*[:\-]?\s*(\d+(?:\.\d+)?)/i);
  if (servingsHit) {
    servings = Number(servingsHit[1]);
    servingsDetected = true;
  }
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
      if (metadata.servings) {
        servings = metadata.servings;
        servingsDetected = true;
      }
      if (metadata.prepMinutes && /prep/i.test(line)) prepMinutes = metadata.prepMinutes;
      if (metadata.prepMinutes && /cook/i.test(line)) cookMinutes = metadata.prepMinutes;
      continue;
    }
    if (/^(ingredients?)\b/i.test(line)) {
      mode = "ingredients";
      continue;
    }
    if (STEP_HEADING.test(line)) {
      mode = "steps";
      continue;
    }
    if (mode === "steps" || /^\d+[.)]\s+/.test(line) || (mode !== "ingredients" && looksLikeRecipeInstruction(line))) {
      steps.push(...splitInstructionLine(line));
      mode = "steps";
      continue;
    }
    const ingredient = parseIngredientLine(line);
    if (ingredient && (mode === "ingredients" || mode === "unknown")) ingredients.push(ingredient);
    else if (!ingredient && looksLikeRecipeInstruction(line)) {
      steps.push(...splitInstructionLine(line));
      mode = "steps";
    }
  }
  const draft = emptyRecipeDraft(detectSlot(textBlock));
  const parsedIngredients = ingredients.length ? ingredients.slice(0, 24) : draft.ingredients;
  const labeledCalories = extractMacro(textBlock, ["calories", "kcal"]);
  const totals = labeledCalories === null ? estimateRecipeMacros(parsedIngredients, 1) : null;
  const reviewNotes: string[] = [];
  let servingsEstimated = false;
  if (!servingsDetected) {
    const totalKcal = labeledCalories ?? totals?.calories ?? 0;
    servings = estimateServingsFromTotals(totalKcal, parsedIngredients, title);
    servingsEstimated = true;
    reviewNotes.push(ESTIMATED_SERVINGS_NOTE);
  }
  const estimated = labeledCalories === null ? estimateRecipeMacros(parsedIngredients, servings) : null;
  if (labeledCalories === null) reviewNotes.push(ESTIMATED_MACROS_NOTE);
  if (!steps.length) reviewNotes.push("No cooking steps were found — add them before saving.");
  const totalPrep = (prepMinutes ?? 0) + (cookMinutes ?? 0);
  return {
    ...normalizeDraft({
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
    }),
    servingsEstimated,
    reviewNotes,
  };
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
        if (!name || looksLikeRecipeInstruction(name)) return [];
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
    ...(src.servingsEstimated === true ? { servingsEstimated: true } : {}),
    ...(Array.isArray(src.reviewNotes)
      ? { reviewNotes: src.reviewNotes.map((note) => text(note, 160)).filter(Boolean).slice(0, 6) }
      : {}),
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
    singleUnit: /\b(wrap|burrito|bowl|shake|smoothie|sandwich|quesadilla|taco|bar)\b/i.test(recipe.title),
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
