import { SITE_URL } from "./config";
import { creatorCode } from "./referral";

export const SHARE_REF_STORAGE_KEY = "easylean:share-ref";

function randomRef(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, "").slice(0, 10);
  return `el${Math.random().toString(36).slice(2, 10)}`;
}

export function ensureShareRef(
  storage: Pick<Storage, "getItem" | "setItem"> | null = typeof window === "undefined" ? null : window.localStorage,
): string {
  if (storage) {
    try {
      const existing = creatorCode(storage.getItem(SHARE_REF_STORAGE_KEY));
      if (existing) return existing;
      const made = randomRef();
      storage.setItem(SHARE_REF_STORAGE_KEY, made);
      return made;
    } catch {
      // Fall through to a one-off code.
    }
  }
  return randomRef();
}

export interface PlanShareInput {
  calorieTarget: number;
  proteinFloorG: number;
  refCode?: string | null;
}

/** Public brag line. Calories and protein only — never weight, age, or other private stats. */
export function planShareText({ calorieTarget, proteinFloorG, refCode }: PlanShareInput): string {
  const calories = Math.round(calorieTarget).toLocaleString("en-US");
  const protein = Math.round(proteinFloorG);
  const ref = creatorCode(refCode ?? null);
  const url = ref ? `${SITE_URL}?ref=${encodeURIComponent(ref)}` : SITE_URL;
  return `Just got my 30-day EasyLean plan — ${calories} cal · ${protein}g protein · zero calorie tracking. Try it free: ${url}`;
}

export function planShareContainsPrivateWeight(text: string, weights: readonly number[] = []): boolean {
  if (/\b\d+(\.\d+)?\s?(lb|lbs|kg|pound|pounds)\b/i.test(text)) return true;
  if (/\b(start|goal|current)\s+weight\b/i.test(text)) return true;
  return weights.some((weight) => weight > 0 && new RegExp(`\\b${weight}\\b`).test(text));
}

export async function shareOrCopy(text: string, title = "My EasyLean plan"): Promise<"shared" | "copied" | "failed"> {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      await navigator.share({ title, text });
      return "shared";
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return "failed";
  }
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return "copied";
    }
  } catch {
    return "failed";
  }
  return "failed";
}
