import { NextResponse } from "next/server";
import { emptyRecipeDraft, ESTIMATED_MACROS_NOTE, markEstimatedServings, parseRecipeText, type ParseRecipeResult } from "@/lib/logic/customRecipes";
import { isRecipePhotoEnabled } from "@/lib/recipePhoto";
import { checkAccess } from "@/lib/server/access";
import { consentDenied, hasConsent } from "@/lib/server/consent";
import { parseRecipeWithGemini } from "@/lib/server/gemini";
import { fail, fromOurSite, limited, readFields } from "@/lib/server/request";

export const runtime = "nodejs";

/** Parse a recipe photo or pasted text. Gemini is optional; fallback never blocks saving. */
export async function POST(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  if (limited(req, "recipe-parse", 20)) return fail(429, "slow_down");
  const body = await readFields(req, 2_000_000);
  if (body instanceof Response) return body;

  const text = typeof body.text === "string" ? body.text : "";
  const imageBase64 = typeof body.imageBase64 === "string" ? body.imageBase64.replace(/^data:image\/\w+;base64,/, "") : "";
  const mimeType = typeof body.mimeType === "string" ? body.mimeType : "image/jpeg";

  if (imageBase64 && !isRecipePhotoEnabled()) return fail(403, "photo_disabled");

  let access: Awaited<ReturnType<typeof checkAccess>> = "unreachable";
  try {
    access = await checkAccess();
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not read the account for recipe parsing");
  }
  if (access !== "unreachable" && access.account) {
    if (!(await hasConsent(access.account.user_id))) {
      const denied = await consentDenied(access.account.user_id);
      if (denied) return denied;
    } else {
      const gemini = await parseRecipeWithGemini({ text, imageBase64: imageBase64 || undefined, mimeType });
      if (gemini) {
        const result: ParseRecipeResult = { recipe: markEstimatedServings(gemini, text), source: "gemini" };
        return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
      }
    }
  }

  if (text.trim()) {
    const result: ParseRecipeResult = {
      recipe: parseRecipeText(text),
      source: "text",
      note: ESTIMATED_MACROS_NOTE,
    };
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  }

  const result: ParseRecipeResult = {
    recipe: emptyRecipeDraft(),
    source: "template",
    note: "Photo reading is unavailable right now. Edit this template, or paste the recipe text.",
  };
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
