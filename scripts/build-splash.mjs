/**
 * Draws the picture an iPhone or iPad shows while the app starts from its Home Screen icon: the mark on the app's own
 * background. iOS only takes one that matches the screen exactly. Run after changing the icon or adding a phone:
 *   node scripts/build-splash.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";

/** Width and height in points, and pixels per point. */
const SCREENS = [
  [440, 956, 3], [430, 932, 3], [428, 926, 3], [420, 912, 3], [414, 896, 3], [414, 896, 2], [402, 874, 3], [393, 852, 3],
  [390, 844, 3], [375, 812, 3], [375, 667, 2], [320, 568, 2],
  [1032, 1376, 2], [1024, 1366, 2], [834, 1210, 2], [834, 1194, 2], [820, 1180, 2], [810, 1080, 2], [768, 1024, 2], [744, 1133, 2],
];
const BACKGROUND = "#F5F5F7";
const MARK = 96;
const root = new URL("..", import.meta.url);
const at = (path) => new URL(path, root);

mkdirSync(at("public/splash/"), { recursive: true });
const icon = await sharp(await (await import("node:fs/promises")).readFile(at("public/icons/icon-512.png"))).toBuffer();
const list = [];
for (const [width, height, ratio] of SCREENS) {
  const size = MARK * ratio;
  const corners = Buffer.from(`<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * 0.225}"/></svg>`);
  const mark = await sharp(icon).resize(size, size).composite([{ input: corners, blend: "dest-in" }]).png().toBuffer();
  const name = `${width * ratio}x${height * ratio}.png`;
  await sharp({ create: { width: width * ratio, height: height * ratio, channels: 3, background: BACKGROUND } })
    .composite([{ input: mark }]).png({ palette: true, colours: 128, compressionLevel: 9 }).toFile(decodeURIComponent(at(`public/splash/${name}`).pathname).replace(/^\/(\w:)/, "$1"));
  list.push({ url: `/splash/${name}`, media: `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)` });
}
writeFileSync(at("lib/data/splash.ts"), `// Made by scripts/build-splash.mjs.\nexport const SPLASH_SCREENS = ${JSON.stringify(list, null, 2)};\n`);
console.log(`${list.length} splash screens`);
