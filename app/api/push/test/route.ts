import { NextResponse } from "next/server";
import { checkAccess } from "@/lib/server/access";
import { consentDenied } from "@/lib/server/consent";
import { tooManyShared } from "@/lib/server/account";
import { fail, flooded, fromOurSite, logFailure, tooFast } from "@/lib/server/request";
import { asPerson } from "@/lib/server/supabase";
import { prunePushEndpoint, pushTestAllowed, sendWebPush, vapidReady } from "@/lib/server/webpush";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!pushTestAllowed()) return fail(404, "not_found");
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  if (flooded(req, "push-test", 10)) return fail(429, "slow_down");
  const access = await checkAccess();
  if (access === "unreachable") return fail(503, "try_again");
  if (!access.account || !access.token) return fail(401, "signed_out");
  if (tooFast("push-test", access.account.user_id, 10) || (await tooManyShared("push-test", access.account.user_id, 10))) return fail(429, "slow_down");
  const denied = await consentDenied(access.account.user_id);
  if (denied) return denied;
  if (!vapidReady()) {
    return NextResponse.json(
      { ok: false, message: "Push keys are not configured yet. Add VAPID keys, then try again." },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  try {
    const { data, error } = await asPerson(access.token).from("push_subscriptions").select("endpoint, p256dh, auth");
    if (error) throw error;
    let sent = 0;
    let pruned = 0;
    for (const row of data ?? []) {
      const result = await sendWebPush(
        { endpoint: row.endpoint, p256dh: row.p256dh, auth: row.auth },
        { title: "EasyLean test", body: "Push notifications are working on this device.", url: "/today" },
      );
      if (result === "sent") sent += 1;
      if (result === "gone") {
        pruned += 1;
        await prunePushEndpoint(row.endpoint);
      }
    }
    return NextResponse.json({ ok: true, sent, pruned }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logFailure("Could not send a test reminder", error);
    return NextResponse.json(
      { ok: false, message: "Could not send a test notification right now." },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
}
