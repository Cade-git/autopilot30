import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ACCESS_COOKIE, ownedSubscription } from "@/lib/server/access";
import { siteUrl } from "@/lib/server/env";
import { fail, fromOurSite, limited, readBody } from "@/lib/server/request";
import { portalUrl } from "@/lib/server/stripe";

/**
 * Returns the address of Stripe's page for managing this subscription. With { cancel: true } it
 * opens right on the cancel step. Works for lapsed subscriptions too, so a failed card can be fixed.
 */
export async function POST(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  if (limited(req, "portal", 10)) return fail(429, "slow_down");
  const body = await readBody(req, 200);
  let cancel = false;
  try {
    if (body) cancel = (JSON.parse(body) as { cancel?: unknown } | null)?.cancel === true;
  } catch {
    return fail(400, "bad_request");
  }
  const site = siteUrl();
  if (!site) return fail(503, "not_open");
  const sub = await ownedSubscription((await cookies()).get(ACCESS_COOKIE)?.value);
  if (sub === "unreachable") return fail(503, "try_again");
  if (!sub) return fail(404, "no_subscription");
  try {
    return NextResponse.json({ url: await portalUrl(sub, `${site}/progress`, cancel) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Portal failed");
    return fail(502, "portal_failed");
  }
}
