"use client";

import { memo, useState } from "react";
import { mealPhotoSrc, type MealPhotoSize } from "@/lib/data/meals";
import type { Meal } from "@/lib/types";

const PHOTO_PX: Record<MealPhotoSize, number> = { thumb: 384, full: 800 };

/**
 * Overhead meal photo for a library meal. Photos live under /public/meals so they
 * stay on this origin and satisfy img-src 'self'. A missing file keeps a quiet
 * emoji fallback instead of a broken-image icon.
 */
export const Dish = memo(function Dish({
  meal,
  className = "",
  priority = false,
  size = "thumb",
}: {
  meal: Meal;
  className?: string;
  priority?: boolean;
  size?: MealPhotoSize;
}) {
  const [failed, setFailed] = useState(false);
  const photoSrc = mealPhotoSrc(meal.id, size);
  const showPhoto = !!photoSrc && !failed;
  const px = PHOTO_PX[size];

  return (
    <span
      className={`relative inline-block aspect-square shrink-0 overflow-hidden rounded-2xl bg-inset shadow-soft ring-1 ring-black/[0.06] ${className}`}
    >
      {showPhoto ? (
        <img
          src={photoSrc ?? undefined}
          alt={meal.name}
          width={px}
          height={px}
          decoding="async"
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          className="size-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="grid size-full place-items-center bg-inset text-[1.35em] leading-none" aria-hidden>
          {meal.emoji}
        </span>
      )}
    </span>
  );
});
