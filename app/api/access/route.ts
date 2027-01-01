import { NextResponse } from "next/server";
import { checkAccess } from "@/lib/server/access";
import { accountIsGone } from "@/lib/server/account";
import { hasConsent, hasCurrentConsent, hasRecipeImportConsent, readConsent } from "@/lib/server/consent";
import { fail, flooded, limited, tooFast } from "@/lib/server/request";

const USER_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Tells the app who is signed in and whether they have paid. A device that still holds somebody's data names them in
 * X-Device-User; when nobody is signed in any more, "deleted" says whether that account is gone for good.
 */
export async function GET(req: Request) {
  if (flooded(req, "access", 120)) return fail(429, "slow_down");
  const access = await checkAccess(readConsent);
  if (access === "unreachable") return fail(503, "try_again");
  const user = access.account?.user_id ?? null;
  if (tooFast("access", user, 120)) return fail(429, "slow_down");
  const [consented, currentConsent, importConsent] = user ? await Promise.all([hasConsent(user), hasCurrentConsent(user), hasRecipeImportConsent(user)]) : [false, false, false];
  const device = req.headers.get("x-device-user") ?? "";
  const deleted = !user && USER_ID.test(device) && !limited(req, "access-device", 240) && (await accountIsGone(device));
  return NextResponse.json(
    { paid: access.paid, user, email: access.account?.email ?? null, consented, currentConsent, importConsent, ...(deleted ? { deleted } : {}) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
