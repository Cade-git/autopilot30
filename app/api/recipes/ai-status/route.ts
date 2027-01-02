import { NextResponse } from "next/server";
import { consentDenied } from "@/lib/server/consent";
import { recipeAiAllowed, recipeAiEnabled, recipeAiLimits, recipeLinkEnabled, recipeProvider } from "@/lib/server/recipeAiConfig";
import { readAccess } from "@/lib/server/recipeAi/gate";
import { placesLeft } from "@/lib/server/recipeAi/quota";
import { fail } from "@/lib/server/request";

export const runtime = "nodejs";

/**
 * Video import is gone, but older copies of the app still read this. Without it they would hide photo and link import
 * too. Phones can open a saved copy of a page weeks after a release, so keep it for several months.
 */
const NO_VIDEO = { enabled: false, remainingToday: 0, dailyLimit: 0, maxSeconds: 0, maxMb: 0 };

/** What this person may import right now. The import routes check it all again. */
export async function GET() {
  const access = await readAccess();
  if (access === "unreachable") return fail(503, "try_again");
  if (!access.account) return fail(401, "signed_out");
  const denied = await consentDenied(access.account.user_id);
  if (denied) return denied;
  const { account, paid } = access;
  const allowed = paid && recipeAiAllowed(account.email);
  let photosLeft: number | null = null;
  if (allowed && recipeAiEnabled("photo") && recipeProvider("photo")) {
    try {
      photosLeft = (await placesLeft(account.user_id)).photo;
    } catch (error) {
      // Without the counts nothing could be capped, so nothing is offered.
      console.error(error instanceof Error ? error.message : "Could not count recipe imports");
    }
  }
  return NextResponse.json(
    {
      link: { enabled: allowed && recipeLinkEnabled() },
      photo: { enabled: photosLeft !== null, remainingToday: photosLeft ?? 0, dailyLimit: recipeAiLimits("photo").perUser },
      video: NO_VIDEO,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
