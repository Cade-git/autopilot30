import { NextResponse } from "next/server";
import { currentAccount } from "@/lib/server/account";
import { siteUrl } from "@/lib/server/env";
import { fail, flooded, readFields, tooFast } from "@/lib/server/request";
import { customerId, portalUrl, subscriptionId } from "@/lib/server/stripe";

/**
 * Returns the address of Stripe's page for managing this account's subscription. With { cancel: true } it
 * opens right on the cancel step. Works for lapsed subscriptions too, so a failed card can be fixed.
 */
export async function POST(req: Request) {
  if (flooded(req, "portal", 10)) return fail(429, "slow_down");
  const body = await readFields(req, 200);
  if (body instanceof Response) return body;
  const site = siteUrl();
  if (!site) return fail(503, "not_open");
  const account = await currentAccount();
  if (account === "unreachable") return fail(503, "try_again");
  if (!account) return fail(401, "signed_out");
  if (tooFast("portal", account.user_id, 10)) return fail(429, "slow_down");
  const customer = customerId(account);
  const subscription = subscriptionId(account);
  if (!customer || !subscription) return fail(404, "no_subscription");
  try {
    const url = await portalUrl(customer, `${site}/account`, body.cancel === true ? subscription : null);
    return NextResponse.json({ url }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Portal failed");
    return fail(502, "portal_failed");
  }
}
