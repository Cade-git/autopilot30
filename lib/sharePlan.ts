import { SITE_URL } from "./config";
import { isPaywallEnabled } from "./flags";

export const REF_STORAGE_KEY = "easylean:ref";
export const SHARE_REF_STORAGE_KEY = "easylean:share-ref";

const REF_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

export function sanitizeRefCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim();
  return REF_PATTERN.test(value) ? value : null;
}

export function readRefFromSearch(search: string): string | null {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  return sanitizeRefCode(params.get("ref"));
}

export function captureRefFromSearch(
  search: string,
  storage: Pick<Storage, "getItem" | "setItem"> | null = typeof window === "undefined" ? null : window.localStorage,
): string | null {
  const code = readRefFromSearch(search);
  if (!code || !storage) return code;
  try {
    storage.setItem(REF_STORAGE_KEY, code);
  } catch {
    // Private mode: the in-memory code can still ride along this session if the caller keeps it.
  }
  return code;
}

export function readStoredRef(
  storage: Pick<Storage, "getItem"> | null = typeof window === "undefined" ? null : window.localStorage,
): string | null {
  if (!storage) return null;
  try {
    return sanitizeRefCode(storage.getItem(REF_STORAGE_KEY));
  } catch {
    return null;
  }
}

function randomRef(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, "").slice(0, 10);
  return `el${Math.random().toString(36).slice(2, 10)}`;
}

export function ensureShareRef(
  storage: Pick<Storage, "getItem" | "setItem"> | null = typeof window === "undefined" ? null : window.localStorage,
): string {
  if (storage) {
    try {
      const existing = sanitizeRefCode(storage.getItem(SHARE_REF_STORAGE_KEY));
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
  const ref = sanitizeRefCode(refCode ?? null);
  const url = ref ? `${SITE_URL}?ref=${encodeURIComponent(ref)}` : SITE_URL;
  return `Just got my 30-day EasyLean plan — ${calories} cal · ${protein}g protein · no calorie counting. ${isPaywallEnabled() ? "Try it" : "Try it free"}: ${url}`;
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
