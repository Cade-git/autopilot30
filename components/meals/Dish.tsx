"use client";

import { memo, useState } from "react";
import { mealPhotoSrc } from "@/lib/data/meals";
import type { Meal } from "@/lib/types";

/**
 * Overhead meal photo for a library meal. Photos live under /public/meals so they
 * stay on this origin and satisfy img-src 'self'. A missing file keeps a quiet
 * emoji fallback instead of a broken-image icon.
 */
export const Dish = memo(function Dish({
  meal,
  className = "",
  priority = false,
  sizes = "64px",
}: {
  meal: Meal;
  className?: string;
  priority?: boolean;
  sizes?: string;
}) {
  const [failed, setFailed] = useState(false);
  const photoSrc = mealPhotoSrc(meal.id);
  const showPhoto = !!photoSrc && !failed;

  return (
    <span
      className={`relative inline-block shrink-0 overflow-hidden rounded-2xl bg-inset shadow-soft ring-1 ring-black/[0.06] ${className}`}
    >
      {showPhoto ? (
        <img
          src={photoSrc ?? undefined}
          alt=""
          width={384}
          height={384}
          sizes={sizes}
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
