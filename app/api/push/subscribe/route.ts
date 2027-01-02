import { NextResponse } from "next/server";
import { checkAccess } from "@/lib/server/access";
import { consentDenied, readConsent } from "@/lib/server/consent";
import { tooManyShared } from "@/lib/server/account";
import { fail, flooded, fromOurSite, logFailure, readFields, tooFast } from "@/lib/server/request";
import { asPerson, db } from "@/lib/server/supabase";
import { isPushService } from "@/lib/server/webpush";

export const runtime = "nodejs";

function readSubscription(body: Record<string, unknown>) {
  const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
  const keys = typeof body.keys === "object" && body.keys !== null ? (body.keys as Record<string, unknown>) : body;
  const p256dh = typeof keys.p256dh === "string" ? keys.p256dh : "";
  const auth = typeof keys.auth === "string" ? keys.auth : "";
  if (endpoint.length > 2000 || !p256dh || !auth || p256dh.length > 200 || auth.length > 200) return null;
  if (!isPushService(endpoint)) {
    console.error(`Reminders were asked for from an unknown push service: ${URL.canParse(endpoint) ? new URL(endpoint).hostname.slice(0, 100) : "not an address"}`);
    return null;
  }
  return { endpoint, p256dh, auth, userAgent: typeof body.userAgent === "string" ? body.userAgent.slice(0, 240) : null };
}

export async function POST(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  if (flooded(req, "push-sub", 30)) return fail(429, "slow_down");
  const access = await checkAccess(readConsent);
  if (access === "unreachable") return fail(503, "try_again");
  if (!access.account || !access.token) return fail(401, "signed_out");
  if (tooFast("push-sub", access.account.user_id, 30) || (await tooManyShared("push-sub", access.account.user_id, 30))) return fail(429, "slow_down");
  const denied = await consentDenied(access.account.user_id);
  if (denied) return denied;
  const body = await readFields(req, 8_000);
  if (body instanceof Response) return body;
  const sub = readSubscription(body);
  if (!sub) return fail(400, "bad_request");
  try {
    // By the server, because on a shared phone the same device may still belong to the last person signed in there.
    await db("save_push_device", {
      p_user: access.account.user_id, p_endpoint: sub.endpoint, p_p256dh: sub.p256dh, p_auth: sub.auth, p_agent: sub.userAgent,
    });
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logFailure("Could not save a device for reminders", error);
    return fail(503, "try_again");
  }
}

export async function DELETE(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  const access = await checkAccess(readConsent);
  if (access === "unreachable") return fail(503, "try_again");
  if (!access.account || !access.token) return fail(401, "signed_out");
  const denied = await consentDenied(access.account.user_id);
  if (denied) return denied;
  const body = await readFields(req, 4_000);
  if (body instanceof Response) return body;
  const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
  // Always one named device. Without a name this used to forget every device of the person, their other phone too.
  if (!endpoint) return fail(400, "bad_request");
  try {
    const { error } = await asPerson(access.token).from("push_subscriptions").delete().eq("user_id", access.account.user_id).eq("endpoint", endpoint);
    if (error) throw error;
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logFailure("Could not remove a device from reminders", error);
    return fail(503, "try_again");
  }
}
