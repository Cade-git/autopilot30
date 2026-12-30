/**
 * Draws the picture an iPhone or iPad shows while the app starts from its Home Screen icon: the mark on the app's own
 * background, the same in dark mode. Run after changing the icon or adding a size to lib/ui/splashSizes.json:
 *   node scripts/generate-splash.mjs
 */
import { mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const MARK = 112;
const folder = at("public/splash");
mkdirSync(folder, { recursive: true });
const icon = readFileSync(at("public/icons/icon-512.png"));
const made = new Set();
for (const { width, height, ratio } of JSON.parse(readFileSync(at("lib/ui/splashSizes.json"), "utf8"))) {
  const size = MARK * ratio;
  const corners = Buffer.from(`<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * 0.225}"/></svg>`);
  const mark = await sharp(icon).resize(size, size).composite([{ input: corners, blend: "dest-in" }]).png().toBuffer();
  const name = `apple-${width * ratio}x${height * ratio}.png`;
  await sharp({ create: { width: width * ratio, height: height * ratio, channels: 3, background: "#f5f5f7" } })
    .composite([{ input: mark }]).png({ palette: true, colours: 128, compressionLevel: 9 }).toFile(`${folder}/${name}`);
  made.add(name);
}
for (const name of readdirSync(folder)) if (/^(apple-)?\d+x\d+\.png$/.test(name) && !made.has(name)) rmSync(`${folder}/${name}`);
console.log(`${made.size} start pictures`);
