"use client";

import { Apple, Coffee, Sandwich, Soup, Utensils } from "lucide-react";
import { memo, useState } from "react";
import { mealPhotoSrc, type MealPhotoSize } from "@/lib/data/meals";
import type { Meal, MealSlot } from "@/lib/types";

const PHOTO_PX: Record<MealPhotoSize, number> = { thumb: 384, full: 800 };

/** A small picture for food that has no photo: which meal of the day it is. The words beside it say the same. */
export const SLOT_ICON: Record<MealSlot, typeof Coffee> = { breakfast: Coffee, lunch: Sandwich, dinner: Soup, snack: Apple };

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
          // The photo a screen opens on takes the place of the same photo in the outline: not even one empty frame.
          decoding={priority ? "sync" : "async"}
          loading={priority || eager ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          className="size-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="grid size-full place-items-center text-link/40" aria-hidden>
          <SlotIcon slot={meal.slot} className="size-[36%] min-h-4 min-w-4" />
        </span>
      )}
    </span>
  );
});

/** The icon for a meal of the day, and a fork and knife for anything else. */
export function SlotIcon({ slot, className, size }: { slot: MealSlot; className?: string; size?: number }) {
  const Icon = SLOT_ICON[slot] ?? Utensils;
  return <Icon className={className} size={size} strokeWidth={1.75} data-slot-icon={slot in SLOT_ICON ? slot : "meal"} />;
}
