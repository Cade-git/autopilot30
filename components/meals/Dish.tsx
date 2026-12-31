"use client";

import { Utensils } from "lucide-react";
import { memo, useState } from "react";
import { mealPhotoSrc, type MealPhotoSize } from "@/lib/data/meals";
import type { Meal } from "@/lib/types";

const PHOTO_PX: Record<MealPhotoSize, number> = { thumb: 384, full: 800 };

/**
 * Overhead meal photo for a library meal. Photos live under /public/meals so they
 * stay on this origin and satisfy img-src 'self'. A meal without a photo, or one whose
 * file is missing, gets a quiet placeholder tile instead of a broken-image icon.
 */
export const Dish = memo(function Dish({
  meal,
  className = "",
  priority = false,
  eager = false,
  size = "thumb",
  decorative = false,
  photoOnly = false,
}: {
  meal: Meal;
  className?: string;
  /** The one photo a screen opens on: loaded at once and ahead of the others. */
  priority?: boolean;
  /** Loaded at once, without jumping the queue. For the first rows of a list or a sheet. */
  eager?: boolean;
  size?: MealPhotoSize;
  /** The photo sits inside a control that already names the meal, so a screen reader skips it. */
  decorative?: boolean;
  /** Draw nothing at all when there is no photo, instead of the placeholder. */
  photoOnly?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const photoSrc = mealPhotoSrc(meal.id, size);
  const showPhoto = !!photoSrc && !failed;
  const px = PHOTO_PX[size];
  if (photoOnly && !showPhoto) return null;

  return (
    <span
      className={`photo-well relative inline-block aspect-square shrink-0 overflow-hidden rounded-control shadow-control ring-1 ring-black/[0.06] ${className}`}
    >
      {showPhoto ? (
        <img
          src={photoSrc ?? undefined}
          alt={decorative ? "" : meal.name}
          width={px}
          height={px}
          decoding="async"
          loading={priority || eager ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          className="size-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="grid size-full place-items-center text-link/40" aria-hidden>
          <Utensils className="size-[36%] min-h-4 min-w-4" strokeWidth={1.75} />
        </span>
      )}
    </span>
  );
});
