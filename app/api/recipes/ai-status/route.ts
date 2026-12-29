import { NextResponse } from "next/server";
import { consentDenied } from "@/lib/server/consent";
import { recipeAiAllowed, recipeAiEnabled, recipeAiLimits, recipeLinkEnabled, recipeProvider, videoMaxMb, videoMaxSeconds, type RecipeAiKind } from "@/lib/server/recipeAiConfig";
import { readAccess } from "@/lib/server/recipeAi/gate";
import { placesLeft } from "@/lib/server/recipeAi/quota";
import { fail } from "@/lib/server/request";

export const runtime = "nodejs";

/** What this person may import right now. The import routes check it all again. */
export async function GET() {
  const access = await readAccess();
  if (access === "unreachable") return fail(503, "try_again");
  if (!access.account) return fail(401, "signed_out");
  const denied = await consentDenied(access.account.user_id);
  if (denied) return denied;
  const { account, paid } = access;
  const open = (kind: RecipeAiKind) => paid && recipeAiEnabled(kind) && recipeAiAllowed(account.email) && !!recipeProvider(kind);
  let left = { photo: 0, video: 0 };
  let counted = false;
  if (open("photo") || open("video")) {
    try {
      left = await placesLeft(account.user_id);
      counted = true;
    } catch (error) {
      // Without the counts nothing could be capped, so nothing is offered.
      console.error(error instanceof Error ? error.message : "Could not count recipe imports");
    }
  }
  const show = (kind: RecipeAiKind) => {
    const enabled = counted && open(kind);
    return { enabled, remainingToday: enabled ? left[kind] : 0, dailyLimit: recipeAiLimits(kind).perUser };
  };
  return NextResponse.json(
    { link: { enabled: paid && recipeLinkEnabled() && recipeAiAllowed(account.email) }, photo: show("photo"), video: { ...show("video"), maxSeconds: videoMaxSeconds(), maxMb: videoMaxMb() } },
    { headers: { "Cache-Control": "no-store" } },
  );
}
