import sizes from "./splashSizes.json";

/** The start pictures made by scripts/generate-splash.mjs. iOS only takes one that matches the screen exactly. */
export const SPLASH_SCREENS = sizes.map(({ width, height, ratio }) => ({
  url: `/splash/apple-${width * ratio}x${height * ratio}.png`,
  media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
}));
