/** The look the shared pictures have in common. Plain values: a picture can't read the page's CSS variables for colour. */
export const PAGE = "#f5f5f7";
export const SURFACE = "#ffffff";
export const INK = "#1d1d1f";
export const MUTED = "#606066";
export const LINE = "#dedee3";
export const ACCENT = "#007aff";
export const PALE = "#e6f1ff";
export const SANS = "var(--font-dm), Arial, sans-serif";
const SERIF = "var(--font-fraunces), Georgia, serif";
/** Pin Fraunces to a display optical size so html-to-image does not fall back to a tight text cut. */
export const FRAUNCES_DISPLAY = {
  fontFamily: SERIF,
  fontWeight: 500,
  fontOpticalSizing: "none" as const,
  fontVariationSettings: '"opsz" 144, "wght" 500',
};
/** Lower optical size keeps Fraunces hairlines, especially the "e" crossbar, visible in the PNG. */
export const FRAUNCES_HEADLINE = {
  fontFamily: SERIF,
  fontWeight: 600,
  fontOpticalSizing: "none" as const,
  fontVariationSettings: '"opsz" 36, "wght" 600',
};
