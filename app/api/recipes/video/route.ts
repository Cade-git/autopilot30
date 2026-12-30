import { NextResponse } from "next/server";
import { ESTIMATED_MACROS_NOTE } from "@/lib/logic/customRecipes";
import { readRecipeLink } from "@/lib/recipeLink";
import { VIDEO_TIMEOUT_MS, videoMaxMb, videoMaxSeconds, type RecipeProviderName } from "@/lib/server/recipeAiConfig";
import { importGate, readAccess } from "@/lib/server/recipeAi/gate";
import { extractWithinQuota, notARecipeMessage, refuse, refuseExtract, type ExtractResult } from "@/lib/server/recipeAi/quota";
import { deleteUpload, ownsUpload, readUpload, typeOfUpload, uploadSize } from "@/lib/server/recipeAi/storage";
import { looksLikeRecipe, tiktokCaption } from "@/lib/server/recipeAi/tiktok";
import { RecipeAiError } from "@/lib/server/recipeAi/types";
import { fail, fromOurSite, readFields } from "@/lib/server/request";

export const runtime = "nodejs";
/** The 90 seconds a video gets, plus time to delete the files and write the log. */
export const maxDuration = 120;

const INSTAGRAM = "Instagram doesn't let apps pull videos. Save the Reel to your phone and upload it here (paste the caption too for best results).";
const TIKTOK = "We couldn't read this TikTok. Paste the caption or save the video and upload it.";

function finish(result: ExtractResult, provider: RecipeProviderName): Response {
  if (!("recipe" in result)) return refuseExtract("video", result);
  if (!result.recipe.isRecipe) return refuse(422, "not_a_recipe", notARecipeMessage());
  return NextResponse.json(
    { recipe: result.recipe, source: provider, note: ESTIMATED_MACROS_NOTE, remainingToday: result.remaining },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** Reads a recipe from an uploaded video ({ path }) or a link ({ url }), with an optional pasted caption. */
export async function POST(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  const gate = await importGate(await readAccess(), "video");
  if (gate instanceof Response) return gate;
  const body = await readFields(req, 40_000);
  if (body instanceof Response) return body;
  const caption = typeof body.caption === "string" ? body.caption.trim().slice(0, 8000) : "";
  const userId = gate.account.user_id;
  try {
    if (typeof body.path === "string") return await fromUpload(userId, gate.provider, body.path, caption);
    return await fromLink(userId, gate.provider, body.url, caption);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not import a video");
    return fail(503, "try_again");
  }
}

async function fromUpload(userId: string, provider: RecipeProviderName, path: string, caption: string): Promise<Response> {
  if (!ownsUpload(userId, path)) return fail(400, "bad_request");
  try {
    const size = await uploadSize(path);
    if (size === null) return refuse(404, "no_upload", "That upload didn't finish. Try again.");
    if (size > videoMaxMb() * 1024 * 1024) return refuse(413, "too_large", `That video is over ${videoMaxMb()} MB. Try a shorter one.`);
    const result = await extractWithinQuota(userId, "video", provider, VIDEO_TIMEOUT_MS, async (extractor, common) => {
      if (!extractor.fromVideo) throw new RecipeAiError("provider", "This provider can't read video");
      const bytes = await readUpload(path);
      return extractor.fromVideo({ ...common, video: { kind: "file", bytes, mimeType: typeOfUpload(path) }, maxSeconds: videoMaxSeconds(), caption });
    });
    return finish(result, provider);
  } finally {
    await deleteUpload(path); // read or not, the video goes
  }
}

async function fromLink(userId: string, provider: RecipeProviderName, raw: unknown, caption: string): Promise<Response> {
  const link = readRecipeLink(raw);
  if (!link) return refuse(400, "bad_link", "Paste a link to a YouTube, TikTok, or Instagram video.");
  if (link.site === "instagram") return refuse(422, "needs_upload", INSTAGRAM);
  if (link.site === "tiktok") {
    const posted = await tiktokCaption(link.url);
    const text = [posted.caption, caption].filter(Boolean).join("\n\n");
    if (!looksLikeRecipe(text)) return refuse(422, "needs_upload", TIKTOK);
    const result = await extractWithinQuota(userId, "video", provider, VIDEO_TIMEOUT_MS, (extractor, common) =>
      extractor.fromText({ ...common, text, sourceType: "link", credit: { sourceUrl: link.url, creatorHandle: posted.creator ?? undefined } }));
    if ("recipe" in result && !result.recipe.isRecipe) return refuse(422, "needs_upload", TIKTOK);
    return finish(result, provider);
  }
  return finish(await extractWithinQuota(userId, "video", provider, VIDEO_TIMEOUT_MS, async (extractor, common) => {
    if (!extractor.fromVideo) throw new RecipeAiError("provider", "This provider can't read video");
    return extractor.fromVideo({ ...common, video: { kind: "youtube", url: link.url }, maxSeconds: videoMaxSeconds(), caption, credit: { sourceUrl: link.url } });
  }), provider);
}
