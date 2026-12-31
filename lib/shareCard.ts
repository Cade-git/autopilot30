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
  /** Stands in for a meal without a photo. */
  emoji?: string;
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
    const imageSrc = sameOriginPath(meal ? mealPhotoSrc(meal.id, "full") : null);
    return { slot: planned.slot, name: meal?.name ?? "Meal", ...(imageSrc ? { imageSrc } : meal ? { emoji: meal.emoji } : {}) };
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

function errorName(error: unknown): string | null {
  return typeof error === "object" && error !== null && "name" in error ? String((error as { name: string }).name) : null;
}

function isAbortError(error: unknown): boolean {
  return errorName(error) === "AbortError";
}

function isNotAllowedError(error: unknown): boolean {
  return errorName(error) === "NotAllowedError";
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

async function waitForCardImages(node: HTMLElement): Promise<void> {
  if (typeof node.querySelectorAll !== "function") return;
  const images = [...node.querySelectorAll("img")];
  await Promise.all(
    images.map((image) => {
      if (image.complete) return Promise.resolve();
      return new Promise<void>((resolve) => {
        image.addEventListener("load", () => resolve(), { once: true });
        image.addEventListener("error", () => resolve(), { once: true });
      });
    }),
  );
}

/** The picture library could not be fetched. Asking again works once there is a connection. */
export class PictureLibraryError extends Error {}

/** The picture library is 100 KB and few people share, so it is only fetched when a picture is made. */
const pictureLibrary = () =>
  import("html-to-image").catch((cause: unknown) => {
    throw new PictureLibraryError("The picture library did not load", { cause });
  });

/** Rasterize the card node to a PNG Blob. Call this before the share tap so iOS keeps transient activation. */
export async function renderShareCardBlob(node: HTMLElement): Promise<Blob | null> {
  if (typeof window === "undefined") return null;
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
  const { toBlob } = await pictureLibrary();
  await waitForCardImages(node);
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
  // Safari can cancel the download if the object URL is revoked immediately.
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

function downloadResult(blob: Blob, filename: string): ShareCardResult {
  try {
    downloadPng(blob, filename);
    return "downloaded";
  } catch {
    return "failed";
  }
}

/**
 * Share a cached PNG from the tap handler. `navigator.share` is invoked before any await
 * so iOS Safari still treats it as a user gesture. File shares send `{ files, text }` only.
 */
export function shareOrDownloadBlob(blob: Blob, opts: ShareCardImageOptions = {}): Promise<ShareCardResult> {
  if (typeof window === "undefined" || typeof document === "undefined") return Promise.resolve("failed");
  const filename = opts.filename ?? SHARE_CARD_FILENAME;
  const file = new File([blob], filename, { type: "image/png" });
  const payload: ShareData = { files: [file] };
  if (opts.text) payload.text = opts.text;

  if (typeof navigator !== "undefined" && typeof navigator.share === "function" && navigator.canShare?.({ files: [file] })) {
    try {
      return navigator.share(payload).then(
        () => "shared" as const,
        (error: unknown) => {
          if (isAbortError(error)) return "cancelled";
          if (isNotAllowedError(error)) return downloadResult(blob, filename);
          return "failed";
        },
      );
    } catch (error) {
      if (isAbortError(error)) return Promise.resolve("cancelled");
      if (isNotAllowedError(error)) return Promise.resolve(downloadResult(blob, filename));
      return Promise.resolve("failed");
    }
  }

  return Promise.resolve(downloadResult(blob, filename));
}

/**
 * Rasterize the card in the browser and hand the PNG to the native share sheet,
 * or download it when file sharing is unavailable. Nothing is uploaded.
 * Prefer pre-rendering with `renderShareCardBlob` and sharing on tap via `shareOrDownloadBlob`.
 */
export async function shareCardImage(node: HTMLElement, opts: ShareCardImageOptions = {}): Promise<ShareCardResult> {
  try {
    const blob = await renderShareCardBlob(node);
    if (!blob) return "failed";
    return shareOrDownloadBlob(blob, opts);
  } catch (error) {
    if (isAbortError(error)) return "cancelled";
    return "failed";
  }
}
