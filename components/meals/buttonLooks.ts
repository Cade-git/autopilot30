/** A main button that cannot be pressed yet: grey, with words that can still be read, and no glow. */
export const DISABLED_QUIET = "disabled:!bg-inset disabled:!bg-none disabled:!text-muted disabled:!shadow-none";

/**
 * The button to press on a card that is one of many: filled with the pale brand tint, without the glow of a screen's
 * one main button, so a list of them stays calm.
 */
export const TINT_BUTTON =
  "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full bg-pale px-4 text-sm font-semibold text-link transition-transform duration-press active:scale-[0.978]";

/** A second action beside or under it, as plain words. Still a full-size target. */
export const TEXT_BUTTON =
  "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-3 text-sm font-semibold text-ink transition-transform duration-press active:scale-[0.978]";
