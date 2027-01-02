import { NextResponse } from "next/server";
import { isRecipePlanMode } from "@/lib/logic/recipePlan";
import { checkAccess } from "@/lib/server/access";
import { consentDenied, readConsent } from "@/lib/server/consent";
import { tooManyShared } from "@/lib/server/account";
import { fail, flooded, fromOurSite, logFailure, readFields, tooFast } from "@/lib/server/request";
import { asPerson } from "@/lib/server/supabase";

export const runtime = "nodejs";

/** "Use My Recipes in my plan": Off, Mix, or Only. Kept with the account so every device plans the same way. */
export async function POST(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  if (flooded(req, "recipe-plan-mode", 30)) return fail(429, "slow_down");
  const access = await checkAccess(readConsent);
  if (access === "unreachable") return fail(503, "try_again");
  if (!access.account || !access.token) return fail(401, "signed_out");
  if (tooFast("recipe-plan-mode", access.account.user_id, 30) || (await tooManyShared("recipe-plan-mode", access.account.user_id, 30))) return fail(429, "slow_down");
  const denied = await consentDenied(access.account.user_id);
  if (denied) return denied;
  if (!access.paid) return fail(402, "not_paid");
  const body = await readFields(req, 200);
  if (body instanceof Response) return body;
  if (!isRecipePlanMode(body.mode)) return fail(400, "bad_request");
  try {
    const { error } = await asPerson(access.token).from("recipe_settings").upsert({ user_id: access.account.user_id, plan_mode: body.mode, updated_at: new Date().toISOString() });
    if (error) throw error;
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logFailure("Could not save how recipes are planned", error);
    return fail(503, "try_again");
  }
}
