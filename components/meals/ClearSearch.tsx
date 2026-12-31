import { X } from "lucide-react";
import type { RefObject } from "react";

/**
 * Empties a search field, and goes away with the words. A tap leaves the cursor where it is, so a phone's keyboard
 * neither opens nor closes. Pressed with the keyboard, it hands its place to the field.
 */
export function ClearSearch({ field, onClear }: { field: RefObject<HTMLInputElement | null>; onClear: () => void }) {
  return (
    <button
      type="button"
      aria-label="Clear search"
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        if (e.currentTarget.matches(":focus-visible")) field.current?.focus();
        onClear();
      }}
      className="absolute right-1 top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full text-muted"
    >
      <X size={18} aria-hidden />
    </button>
  );
}
