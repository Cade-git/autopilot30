/** Largest first. Photos are made smaller together until the request fits what the host accepts (about 4.5 MB). */
const SIZES = [
  { edge: 1600, quality: 0.8 },
  { edge: 1600, quality: 0.65 },
  { edge: 1280, quality: 0.65 },
  { edge: 1024, quality: 0.6 },
  { edge: 800, quality: 0.5 },
];
export const MAX_PHOTOS_BASE64 = 3_900_000;

async function toJpeg(bitmap: ImageBitmap, edge: number, quality: number): Promise<string> {
  const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality).split(",")[1] ?? "";
}

/** Resizes recipe photos to JPEG, at most 1600px on the long edge. Drawing them again also drops location data. */
export async function compressRecipeImages(files: readonly File[]): Promise<{ base64: string; mimeType: "image/jpeg" }[]> {
  const bitmaps: ImageBitmap[] = [];
  try {
    for (const file of files) bitmaps.push(await createImageBitmap(file));
    let images: string[] = [];
    for (const { edge, quality } of SIZES) {
      images = [];
      for (const bitmap of bitmaps) images.push(await toJpeg(bitmap, edge, quality));
      if (images.reduce((sum, image) => sum + image.length, 0) <= MAX_PHOTOS_BASE64) break;
    }
    if (images.some((image) => !image)) throw new Error("jpeg");
    return images.map((base64) => ({ base64, mimeType: "image/jpeg" }));
  } finally {
    for (const bitmap of bitmaps) bitmap.close();
  }
}
