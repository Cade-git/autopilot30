import { NextResponse } from "next/server";
import { currentAccount, tooManyShared } from "@/lib/server/account";
import { billingProvider } from "@/lib/server/billingProvider";
import { siteUrl } from "@/lib/server/env";
import { fail, flooded, readFields, tooFast } from "@/lib/server/request";

/** Returns the address of the processor's page for this account's card and invoices. Works for lapsed subscriptions too, so a failed card can be fixed. */
export async function POST(req: Request) {
  if (flooded(req, "portal", 10)) return fail(429, "slow_down");
  const body = await readFields(req, 200);
  if (body instanceof Response) return body;
  if (!siteUrl()) return fail(503, "not_open");
  const account = await currentAccount();
  if (account === "unreachable") return fail(503, "try_again");
  if (!account) return fail(401, "signed_out");
  if (tooFast("portal", account.user_id, 10) || (await tooManyShared("portal", account.user_id, 10))) return fail(429, "slow_down");
  const managePage = billingProvider(account)?.managePage;
  if (!managePage || !account.stripe_subscription_id) return fail(404, "no_subscription");
  try {
    return NextResponse.json({ url: await managePage(account) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Portal failed");
    return fail(502, "portal_failed");
  }
}
