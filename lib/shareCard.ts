import { toBlob } from "html-to-image";
import { targetsOn } from "./checkin";
import { SITE_URL } from "./config";
import { cycleStartDateOf } from "./cycle";
import { getFastFood } from "./data/fastFood";
import { mealPhotoSrc } from "./data/meals";
import { todayKey } from "./dates";
import { currentDayNumber, getMeal, mealExists, setCustomMeals } from "./plan";
import { ensureShareRef } from "./sharePlan";
import type { AppState, MealSlot } from "./types";

/** Story export size. The card node is laid out at these CSS pixels. */
export const SHARE_CARD_WIDTH = 1080;
export const SHARE_CARD_HEIGHT = 1920;
export const SHARE_CARD_FILENAME = "easylean-today.png";
export const SHARE_CARD_HEADLINE = "I didn't count a single calorie.";
export const SHARE_REF_URL_PATTERN = /^https:\/\/easylean\.app\/\?ref=[a-zA-Z0-9_-]{1,64}$/;

export interface TodayShareMeal {
  slot: MealSlot;
  name: string;
  imageSrc?: string;
}

/** Public share payload. Never includes weight, age, name, email, or other personal fields. */
export interface TodayShareData {
  dayNumber: number;
  meals: TodayShareMeal[];
  proteinG: number;
  steps: number;
  refUrl: string;
}

export type ShareCardResult = "shared" | "downloaded" | "cancelled" | "failed";

export interface ShareCardImageOptions {
  text?: string;
  url?: string;
  filename?: string;
}

export interface TodayShareHiddenInput {
  pathname: string;
  demo: boolean;
  filming: boolean;
  onboarding: boolean;
  workoutActive: boolean;
}

function sameOriginPath(src: string | null | undefined): string | undefined {
  if (!src) return undefined;
  if (src.startsWith("/") && !src.startsWith("//")) return src;
  return undefined;
}

export function todayShareRefUrl(code = ensureShareRef()): string {
  return `${SITE_URL}/?ref=${code}`;
}

/**
 * Today's meals, protein floor, and step goal for the share card.
 * Reads existing plan/target helpers; does not change plan math.
 */
export function buildTodayShareData(state: AppState, today = todayKey()): TodayShareData {
  const refUrl = todayShareRefUrl();
  if (!state.profile || !state.targets || state.plan.length === 0) {
    return { dayNumber: 1, meals: [], proteinG: 0, steps: 0, refUrl };
  }

  setCustomMeals(state.customRecipes);
  const start = cycleStartDateOf(state) || state.profile.startDate;
  const dayNumber = currentDayNumber(start, today);
  const day = state.plan.find((d) => d.date === today) ?? state.plan[Math.min(dayNumber, state.plan.length) - 1];
  const date = day?.date ?? today;
  const targets = targetsOn({ targets: state.targets, adjustments: state.adjustments }, date);

  const meals: TodayShareMeal[] = (day?.meals ?? []).map((planned) => {
    const order = planned.fastFoodOrderId ? getFastFood(planned.fastFoodOrderId) : undefined;
    if (order) return { slot: planned.slot, name: `${order.chain}: ${order.order}` };
    const meal = mealExists(planned.mealId) ? getMeal(planned.mealId) : null;
    const imageSrc = sameOriginPath(meal ? mealPhotoSrc(meal.id) : null);
    return imageSrc ? { slot: planned.slot, name: meal?.name ?? "Meal", imageSrc } : { slot: planned.slot, name: meal?.name ?? "Meal" };
  });

  return {
    dayNumber: day?.dayNumber ?? dayNumber,
    meals,
    proteinG: targets.proteinFloorG,
    steps: targets.stepTarget,
    refUrl,
  };
}

/** Same surfaces the review prompt stays off: onboarding, mid-workout, /demo, /film. */
export function isTodayShareHidden(input: TodayShareHiddenInput): boolean {
  const path = input.pathname || "";
  if (input.demo || input.filming || input.onboarding || input.workoutActive) return true;
  if (path === "/demo" || path.startsWith("/demo/")) return true;
  if (path === "/film") return true;
  if (path === "/onboarding" || path.startsWith("/onboarding/")) return true;
  return false;
}

function isAbortError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "name" in error && (error as { name: string }).name === "AbortError";
}

function includeSameOriginNode(node: HTMLElement): boolean {
  if (typeof HTMLImageElement === "undefined" || !(node instanceof HTMLImageElement)) return true;
  const src = node.currentSrc || node.src;
  if (!src) return true;
  try {
    return new URL(src, window.location.href).origin === window.location.origin;
  } catch {
    return false;
  }
}

async function renderCardPng(node: HTMLElement): Promise<Blob | null> {
  const options = {
    pixelRatio: 1,
    cacheBust: true,
    width: SHARE_CARD_WIDTH,
    height: SHARE_CARD_HEIGHT,
    canvasWidth: SHARE_CARD_WIDTH,
    canvasHeight: SHARE_CARD_HEIGHT,
    skipAutoScale: true,
    filter: includeSameOriginNode,
  };
  // iOS Safari can leave images blank on the first paint; keep the second result.
  await toBlob(node, options);
  return toBlob(node, options);
}

function downloadPng(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

/**
 * Rasterize the card in the browser and hand the PNG to the native share sheet,
 * or download it when file sharing is unavailable. Nothing is uploaded.
 */
export async function shareCardImage(node: HTMLElement, opts: ShareCardImageOptions = {}): Promise<ShareCardResult> {
  if (typeof window === "undefined" || typeof document === "undefined") return "failed";
  try {
    const blob = await renderCardPng(node);
    if (!blob) return "failed";
    const filename = opts.filename ?? SHARE_CARD_FILENAME;
    const file = new File([blob], filename, { type: "image/png" });
    const payload: ShareData = { files: [file] };
    if (opts.text) payload.text = opts.text;
    if (opts.url) payload.url = opts.url;

    if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share(payload);
        return "shared";
      } catch (error) {
        if (isAbortError(error)) return "cancelled";
        return "failed";
      }
    }

    downloadPng(blob, filename);
    return "downloaded";
  } catch (error) {
    if (isAbortError(error)) return "cancelled";
    return "failed";
  }
}
