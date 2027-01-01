import { mealPhotoSrc } from "./data/meals";
import { parseDateKey } from "./dates";
import { getMeal, mealExists } from "./plan";
import { sameOriginPath } from "./shareCard";
import type { DailyPlan } from "./types";

/** One dinner on the picture. Only what anybody may see: never an amount, a target, a date or the place they eat out. */
export interface WeekDinner {
  weekday: string;
  name: string;
  imageSrc?: string;
  /** Stands in for a meal without a photo, and for a photo that didn't load. */
  emoji?: string;
  out?: true;
}

export interface WeekDinners {
  dinners: WeekDinner[];
  logoSrc?: string;
}

const LOGO = "/icons/icon-192.png";

/** The dinners of the seven days from `fromDay` on, or of the days that are left. */
export function weekDinners(plan: readonly DailyPlan[], fromDay: number): WeekDinners {
  const dinners = plan.filter((day) => day.dayNumber >= fromDay && day.dayNumber < fromDay + 7).flatMap((day): WeekDinner[] => {
    const dinner = day.meals.find((m) => m.slot === "dinner");
    if (!dinner) return [];
    const weekday = parseDateKey(day.date).toLocaleDateString("en-US", { weekday: "long" });
    if (dinner.fastFoodOrderId) return [{ weekday, name: "Eating out", out: true }];
    if (!mealExists(dinner.mealId)) return [];
    const meal = getMeal(dinner.mealId);
    const imageSrc = sameOriginPath(mealPhotoSrc(meal.id, "full"));
    return [{ weekday, name: meal.name, emoji: meal.emoji, ...(imageSrc && { imageSrc }) }];
  });
  return { dinners, logoSrc: LOGO };
}

/** Longer than this for one photo, and the picture is made without it. */
const PHOTO_MS = 8000;

async function asDataUrl(src: string | undefined): Promise<string | undefined> {
  if (!src) return undefined;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), PHOTO_MS);
  try {
    const res = await fetch(src, { signal: stop.signal });
    const blob = await res.blob();
    // Without a connection the answer can be a page.
    if (!res.ok || !blob.type.startsWith("image/")) return undefined;
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The same week with its photos in it. The picture library gives up on the whole picture when one photo is missing, so
 * they are fetched first, and a dinner whose photo doesn't come shows its emoji.
 */
export async function withPhotosLoaded(week: WeekDinners): Promise<WeekDinners> {
  const [logoSrc, ...photos] = await Promise.all([week.logoSrc, ...week.dinners.map((dinner) => dinner.imageSrc)].map(asDataUrl));
  return {
    dinners: week.dinners.map(({ imageSrc: _src, ...dinner }, i) => ({ ...dinner, ...(photos[i] && { imageSrc: photos[i] }) })),
    ...(logoSrc && { logoSrc }),
  };
}

export const weekDinnersText = (refUrl: string): string => `This week's dinners, picked for me by EasyLean. ${refUrl}`;
