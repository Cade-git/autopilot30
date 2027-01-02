import { NextResponse } from "next/server";
import { currentAccount, tooManyShared } from "@/lib/server/account";
import { fail, flooded, readFields, tooFast } from "@/lib/server/request";
import { changeSubscription, loadSubscription } from "@/lib/server/subscription";

const HEADERS = { "Cache-Control": "no-store" };

/** The signed-in person's subscription. Works with the paywall off and for lapsed subscriptions too. */
export async function GET(req: Request) {
  if (flooded(req, "subscription", 60)) return fail(429, "slow_down");
  const account = await currentAccount();
  if (account === "unreachable") return fail(503, "try_again");
  if (!account) return fail(401, "signed_out");
  if (tooFast("subscription", account.user_id, 60)) return fail(429, "slow_down");
  return NextResponse.json(await loadSubscription(account), { headers: HEADERS });
}

/** The browser's time zone, for the date in the email. */
function knownZone(zone: unknown): string {
  if (typeof zone !== "string" || zone.length > 60) return "UTC";
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: zone }).resolvedOptions().timeZone;
  } catch {
    return "UTC";
  }
}

/** { action: "cancel" } stops future charges and keeps the paid time. { action: "resume" } takes that back before the time is up. */
export async function POST(req: Request) {
  if (flooded(req, "subscription-change", 10)) return fail(429, "slow_down");
  const body = await readFields(req, 200);
  if (body instanceof Response) return body;
  const { action } = body;
  if (action !== "cancel" && action !== "resume") return fail(400, "bad_action");
  const account = await currentAccount();
  if (account === "unreachable") return fail(503, "try_again");
  if (!account) return fail(401, "signed_out");
  if (tooFast("subscription-change", account.user_id, 10) || (await tooManyShared("subscription-change", account.user_id, 10))) return fail(429, "slow_down");
  try {
    const changed = await changeSubscription(account, action, knownZone(body.timeZone));
    return changed === "store" ? fail(409, "use_store") : NextResponse.json(changed, { headers: HEADERS });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not change a subscription");
    return fail(502, "billing_failed");
  }
}
