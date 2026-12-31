import { NextResponse } from "next/server";
import { ESTIMATED_MACROS_NOTE, markEstimatedServings, parseRecipeText, type ParseRecipeResult } from "@/lib/logic/customRecipes";
import type { Access } from "@/lib/server/access";
import { currentConsentDenied } from "@/lib/server/consent";
import { PHOTO_TIMEOUT_MS, recipeAiKilled, recipeProvider } from "@/lib/server/recipeAiConfig";
import { importGate, readAccess } from "@/lib/server/recipeAi/gate";
import { extractWithinQuota, notARecipeMessage, refuse, refuseExtract } from "@/lib/server/recipeAi/quota";
import type { RecipeImage } from "@/lib/server/recipeAi/types";
import { fail, flooded, fromOurSite, overLimit, readFields, tooFast, tooFastDevice } from "@/lib/server/request";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_IMAGES = 4;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

const answer = (result: ParseRecipeResult & { remainingToday?: number }) =>
  NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });

/** The photos in the request, or why they can't be used. `imageBase64` is how older open pages send one photo. */
function readImages(body: Record<string, unknown>): RecipeImage[] | "bad_request" | "too_large" {
  const rows: unknown[] = Array.isArray(body.images) ? body.images
    : body.imageBase64 ? [{ base64: body.imageBase64, mimeType: body.mimeType ?? "image/jpeg" }] : [];
  if (rows.length > MAX_IMAGES) return "bad_request";
  const images: RecipeImage[] = [];
  for (const row of rows) {
    const { base64: raw, mimeType: type } = (row ?? {}) as { base64?: unknown; mimeType?: unknown };
    const mimeType = TYPES.find((t) => t === type);
    if (typeof raw !== "string" || !mimeType) return "bad_request";
    const base64 = raw.replace(/^data:image\/\w+;base64,/, "");
    if (!base64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return "bad_request";
    if (base64.length * 0.75 > MAX_IMAGE_BYTES) return "too_large";
    images.push({ base64, mimeType });
  }
  return images;
}

/** Reads a recipe from one to four photos, or from pasted text. */
export async function POST(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  const access = await readAccess();
  const signedIn = access !== "unreachable" && !!access.account;
  // Signed-in people are counted by user ID, everyone else by device.
  if (flooded(req, "recipe-parse", 20)) return fail(429, "slow_down");
  if (signedIn ? tooFast("recipe-parse", access.account!.user_id, 20) : tooFastDevice(req, "recipe-parse", 20)) return fail(429, "slow_down");
  // A photo: whether they may import one is settled before it is read into memory. Asked once, because asking counts.
  const early = signedIn && Number(req.headers.get("content-length") ?? 0) > 200_000 ? await importGate(access, "photo") : null;
  if (early instanceof Response) return early;
  // Strangers may only paste text, so they can't make us hold large bodies.
  const body = await readFields(req, signedIn ? 45_000_000 : 200_000);
  if (body instanceof Response) return body.status === 413 && access !== "unreachable" && !signedIn ? fail(401, "signed_out") : body;

  if (body.images !== undefined || body.imageBase64) {
    const gate = early ?? (await importGate(access, "photo"));
    if (gate instanceof Response) return gate;
    const images = readImages(body);
    if (images === "too_large") return refuse(413, "too_large", "That photo is too large. Try a smaller one.");
    if (images === "bad_request" || !images.length) return fail(400, "bad_request");
    const caption = typeof body.text === "string" ? body.text.trim() : "";
    let result;
    try {
      result = await extractWithinQuota(gate.account.user_id, "photo", gate.provider, PHOTO_TIMEOUT_MS, (extractor, common) =>
        extractor.fromImage({ ...common, images, caption }));
    } catch (error) {
      console.error(error instanceof Error ? error.message : "Could not count a photo import");
      return fail(503, "try_again");
    }
    if (!("recipe" in result)) return refuseExtract("photo", result);
    if (!result.recipe.isRecipe) return refuse(422, "not_a_recipe", notARecipeMessage());
    return answer({ recipe: result.recipe, source: gate.provider, note: ESTIMATED_MACROS_NOTE, remainingToday: result.remaining });
  }

  const text = typeof body.text === "string" ? body.text.trim().slice(0, 12_000) : "";
  if (!text) return fail(400, "bad_request");
  if (signedIn) {
    const denied = await currentConsentDenied(access.account!.user_id);
    if (denied) return denied;
    const read = await readPastedText(access, text);
    if (read) return answer(read);
  }
  return answer({ recipe: markEstimatedServings(parseRecipeText(text), text), source: "text", note: ESTIMATED_MACROS_NOTE });
}

/**
 * Pasted text shares the photo caps, because it costs money at the same provider. When it can't be used, for any
 * reason, the parser on our own server reads the text instead, so pasting always works.
 */
async function readPastedText(access: Access, text: string): Promise<ParseRecipeResult | null> {
  const provider = recipeProvider("photo");
  const userId = access.account!.user_id;
  if (recipeAiKilled() || !provider || !access.paid || overLimit(`recipe-ai-paste|${userId}`, 5)) return null;
  try {
    const result = await extractWithinQuota(userId, "photo", provider, PHOTO_TIMEOUT_MS, (extractor, common) =>
      extractor.fromText({ ...common, text, sourceType: "photo" }));
    return "recipe" in result && result.recipe.isRecipe ? { recipe: result.recipe, source: provider, note: ESTIMATED_MACROS_NOTE } : null;
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not count a pasted recipe");
    return null;
  }
}
