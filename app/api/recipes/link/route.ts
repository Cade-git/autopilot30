import { NextResponse } from "next/server";
import { ESTIMATED_MACROS_NOTE } from "@/lib/logic/customRecipes";
import { readableText, readRecipePage, siteNameOf } from "@/lib/logic/recipePage";
import { isVideoSite, readPageLink } from "@/lib/recipeLink";
import { PHOTO_TIMEOUT_MS, recipeAiEnabled } from "@/lib/server/recipeAiConfig";
import { importGate, linkGate, readAccess } from "@/lib/server/recipeAi/gate";
import { extractWithinQuota, refuse, refuseExtract } from "@/lib/server/recipeAi/quota";
import { openPage, type PageProblem } from "@/lib/server/recipeWeb/page";
import { fail, fromOurSite, readFields } from "@/lib/server/request";

export const runtime = "nodejs";
/** Eight seconds for the page, 25 for the AI when it is needed, and time to write the log. */
export const maxDuration = 60;

const OTHER_WAYS = "Copy the recipe and paste it as text, or import a screenshot of it.";
const PROBLEMS: Record<PageProblem, [number, string, string]> = {
  blocked: [400, "bad_link", "We can't open that address. Check the link and try again."],
  refused: [422, "site_refused", `That site doesn't let apps read its pages. ${OTHER_WAYS}`],
  not_found: [422, "page_missing", "We couldn't find that page. Check the link and try again."],
  failed: [422, "page_failed", `We couldn't open that page. Try again in a minute. If it still doesn't work: ${OTHER_WAYS[0].toLowerCase()}${OTHER_WAYS.slice(1)}`],
};

/** Reads a recipe from a web page: first from the data the page has for search engines, which is free, then with AI. */
export async function POST(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  const access = await readAccess();
  const person = await linkGate(access);
  if (person instanceof Response) return person;
  const body = await readFields(req, 4_000);
  if (body instanceof Response) return body;
  if (isVideoSite(body.url)) {
    return refuse(400, "video_link", recipeAiEnabled("video")
      ? "That looks like a video site. Paste the link to one video."
      : "Paste the full address of a recipe page.");
  }
  const link = readPageLink(body.url);
  if (!link) return refuse(400, "bad_link", "Paste the full address of a recipe page.");

  const page = await openPage(link.url);
  if ("problem" in page) return refuse(...PROBLEMS[page.problem]);
  const from = { url: page.url, siteName: siteNameOf(page.html, page.host) };
  const found = readRecipePage(page.html, from);
  if (found) {
    return NextResponse.json({ recipe: found, source: "page", note: ESTIMATED_MACROS_NOTE }, { headers: { "Cache-Control": "no-store" } });
  }

  const text = readableText(page.html);
  const none = refuse(422, "not_a_recipe", `We couldn't find a recipe on that page. ${OTHER_WAYS}`);
  if (text.length < 200) return none; // built in the browser, so there is nothing to read here
  const gate = await importGate(access, "photo", "page");
  if (gate instanceof Response) return gate.status === 429 ? gate : none;
  try {
    const result = await extractWithinQuota(gate.account.user_id, "photo", gate.provider, PHOTO_TIMEOUT_MS, (extractor, common) =>
      extractor.fromText({ ...common, text, sourceType: "website", credit: { sourceUrl: from.url, siteName: from.siteName } }));
    if (!("recipe" in result)) return refuseExtract("photo", result, "page");
    if (!result.recipe.isRecipe) return none;
    return NextResponse.json(
      { recipe: result.recipe, source: gate.provider, note: ESTIMATED_MACROS_NOTE, remainingToday: result.remaining },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not import a web page");
    return fail(503, "try_again");
  }
}
