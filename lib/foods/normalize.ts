import type { FoodHit } from "../data/foods";

const round = (n: number) => Math.max(0, Math.round(n));
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);

const UNIT_CODES: Record<string, string> = {
  GRM: "g",
  GM: "g",
  GRAM: "g",
  GRAMS: "g",
  G: "g",
  MG: "mg",
  MGM: "mg",
  MLT: "ml",
  ML: "ml",
  OZ: "oz",
  ONZ: "oz",
  OUNCE: "oz",
  OUNCES: "oz",
  LBR: "lb",
  LB: "lb",
  LBS: "lb",
  KGM: "kg",
  KG: "kg",
  CUP: "cup",
  CUPS: "cup",
  TBSP: "tbsp",
  TSP: "tsp",
  EA: "each",
  EACH: "each",
};

/** Map USDA / OFF unit codes such as GRM or MLT onto short labels. */
export function normalizeUnitCode(unit: string): string {
  const key = unit.trim().toUpperCase();
  return UNIT_CODES[key] ?? unit.trim();
}

/** Rewrite unit tokens inside a serving label, including glued forms like 100.0g. */
export function normalizeServingUnits(serving: string): string {
  return serving.replace(/\b(GRM|GM|GRAMS?|MGM|MG|MLT|ML|ONZ|OUNCES?|OZ|LBR|LBS?|KGM|KG|CUPS?|TBSP|TSP|EACH|EA)\b/gi, (raw) => normalizeUnitCode(raw));
}

/** At most 1 decimal, stripping trailing .0: 0.8999999761581421 g → 0.9 g, 100.0 g → 100 g. */
export function formatServingSize(serving: string): string {
  return normalizeServingUnits(serving).replace(/-?\d+(?:\.\d+)?/g, (raw) => {
    const n = Number(raw);
    if (!Number.isFinite(n)) return raw;
    const rounded = Math.round((n + 1e-9) * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  });
}

function offBrand(raw: unknown): string {
  const first = Array.isArray(raw) ? String(raw.find((item) => String(item).trim()) ?? "") : String(raw ?? "").split(",")[0] ?? "";
  return first.replace(/^[a-z]{2}:/i, "").replace(/-/g, " ").trim();
}

function nutrient(food: Record<string, unknown>, ids: number[], numbers: string[], names: string[]): number {
  const list = Array.isArray(food.foodNutrients) ? food.foodNutrients : [];
  for (const row of list) {
    if (typeof row !== "object" || row === null) continue;
    const n = row as Record<string, unknown>;
    const nested = (typeof n.nutrient === "object" && n.nutrient !== null ? n.nutrient : {}) as Record<string, unknown>;
    const id = num(n.nutrientId) ?? num(nested.id);
    const number = String(n.nutrientNumber ?? nested.number ?? "");
    const name = String(n.nutrientName ?? nested.name ?? "").toLowerCase();
    if ((id !== null && ids.includes(id)) || numbers.includes(number) || names.some((label) => name.includes(label))) {
      const value = num(n.value) ?? num(n.amount);
      if (value !== null) return value;
    }
  }
  return 0;
}

export function normalizeUsdaFood(raw: unknown): FoodHit | null {
  if (typeof raw !== "object" || raw === null) return null;
  const food = raw as Record<string, unknown>;
  const name = String(food.description ?? food.lowercaseDescription ?? "").trim();
  if (!name) return null;
  const servingGrams = num(food.servingSize);
  const unit = normalizeUnitCode(String(food.servingSizeUnit ?? "")).toLowerCase();
  const factor = servingGrams && (unit === "g" || unit.startsWith("g")) && unit !== "kg" ? servingGrams / 100 : 1;
  const serving = formatServingSize(
    servingGrams && food.servingSizeUnit
      ? `${servingGrams} ${normalizeUnitCode(String(food.servingSizeUnit))}`
      : food.householdServingFullText
        ? String(food.householdServingFullText)
        : "100 g",
  );
  return {
    id: `usda-${food.fdcId ?? name}`,
    name,
    brand: String(food.brandOwner ?? food.brandName ?? "").trim(),
    servingSize: serving,
    calories: round(nutrient(food, [1008, 2047, 2048], ["208"], ["energy"]) * factor),
    proteinG: round(nutrient(food, [1003], ["203"], ["protein"]) * factor),
    carbs: round(nutrient(food, [1005], ["205"], ["carbohydrate"]) * factor),
    fat: round(nutrient(food, [1004], ["204"], ["lipid", "total fat"]) * factor),
    fiber: round(nutrient(food, [1079], ["291"], ["fiber"]) * factor),
    source: "usda",
  };
}

export function normalizeOffFood(raw: unknown): FoodHit | null {
  if (typeof raw !== "object" || raw === null) return null;
  const wrapper = raw as Record<string, unknown>;
  const food = (typeof wrapper.product === "object" && wrapper.product !== null ? wrapper.product : wrapper) as Record<string, unknown>;
  const name = String(food.product_name_en ?? food.product_name ?? "").trim();
  if (!name) return null;
  const nutriments = (typeof food.nutriments === "object" && food.nutriments !== null ? food.nutriments : {}) as Record<string, unknown>;
  const serving = formatServingSize(String(food.serving_size ?? "").trim() || "100 g");
  const useServing = serving !== "100 g";
  const pick = (servingKey: string, hundredKey: string) => {
    const served = num(nutriments[servingKey]);
    if (useServing && served !== null) return served;
    return num(nutriments[hundredKey]) ?? served ?? 0;
  };
  const kcal = pick("energy-kcal_serving", "energy-kcal_100g") || (pick("energy-kcal_serving", "energy_100g") / 4.184);
  return {
    id: `off-${food.code ?? wrapper.code ?? name}`,
    name,
    brand: offBrand(food.brands),
    servingSize: serving,
    calories: round(kcal),
    proteinG: round(pick("proteins_serving", "proteins_100g")),
    carbs: round(pick("carbohydrates_serving", "carbohydrates_100g")),
    fat: round(pick("fat_serving", "fat_100g")),
    fiber: round(pick("fiber_serving", "fiber_100g")),
    source: "off",
  };
}

export function foodQueryScore(hit: FoodHit, query: string): number {
  const hay = `${hit.name} ${hit.brand}`.toLowerCase();
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length || !tokens.every((token) => hay.includes(token))) return -1;
  const name = hit.name.toLowerCase();
  if (name === query.trim().toLowerCase()) return 100;
  if (name.startsWith(query.trim().toLowerCase())) return 80;
  if (name.includes(query.trim().toLowerCase())) return 60;
  return 40;
}

export function dedupeFoods(hits: FoodHit[], limit = 18, query = ""): FoodHit[] {
  const ranked = query
    ? [...hits].filter((hit) => foodQueryScore(hit, query) >= 0).sort((a, b) => foodQueryScore(b, query) - foodQueryScore(a, query) || Number(b.source === "curated") - Number(a.source === "curated"))
    : hits;
  const seen = new Set<string>();
  const out: FoodHit[] = [];
  for (const hit of ranked) {
    const key = `${hit.name.toLowerCase()}|${hit.brand.toLowerCase()}`;
    if (seen.has(key) || hit.calories <= 0) continue;
    seen.add(key);
    out.push(hit);
    if (out.length >= limit) break;
  }
  return out;
}

export const OFF_FIELDS = "code,product_name,brands,nutriments,serving_size";
export const OFF_USER_AGENT = "EasyLean/1.0 (support@easylean.app)";
export const isBarcode = (query: string) => /^\d{8,14}$/.test(query.trim());

/** Whether an Open Food Facts product says how much energy it has. Without that it would show up as 0 kcal. */
export function hasNutrition(raw: unknown): boolean {
  const product = (raw as { product?: { nutriments?: Record<string, unknown> | null } | null } | null)?.product;
  const facts = product?.nutriments;
  return !!facts && ["energy-kcal_serving", "energy-kcal_100g", "energy_100g"].some((key) => num(facts[key]) !== null);
}
