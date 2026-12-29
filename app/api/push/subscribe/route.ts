import { NextResponse } from "next/server";
import { checkAccess } from "@/lib/server/access";
import { consentDenied } from "@/lib/server/consent";
import { fail, fromOurSite, limited, readFields } from "@/lib/server/request";
import { asPerson } from "@/lib/server/supabase";

export const runtime = "nodejs";

function readSubscription(body: Record<string, unknown>) {
  const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
  const keys = typeof body.keys === "object" && body.keys !== null ? (body.keys as Record<string, unknown>) : body;
  const p256dh = typeof keys.p256dh === "string" ? keys.p256dh : "";
  const auth = typeof keys.auth === "string" ? keys.auth : "";
  if (!endpoint.startsWith("https://") || endpoint.length > 2000 || !p256dh || !auth) return null;
  return { endpoint, p256dh, auth, userAgent: typeof body.userAgent === "string" ? body.userAgent.slice(0, 240) : null };
}

export async function POST(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  if (limited(req, "push-sub", 30)) return fail(429, "slow_down");
  const access = await checkAccess();
  if (access === "unreachable") return fail(503, "try_again");
  if (!access.account || !access.token) return fail(401, "signed_out");
  const denied = await consentDenied(access.account.user_id);
  if (denied) return denied;
  const body = await readFields(req, 8_000);
  if (body instanceof Response) return body;
  const sub = readSubscription(body);
  if (!sub) return fail(400, "bad_request");
  try {
    const { error } = await asPerson(access.token).from("push_subscriptions").upsert({
      user_id: access.account.user_id,
      endpoint: sub.endpoint,
      p256dh: sub.p256dh,
      auth: sub.auth,
      user_agent: sub.userAgent,
      updated_at: new Date().toISOString(),
    }, { onConflict: "endpoint" });
    if (error) throw error;
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail(503, "try_again");
  }
}

export async function DELETE(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  const access = await checkAccess();
  if (access === "unreachable") return fail(503, "try_again");
  if (!access.account || !access.token) return fail(401, "signed_out");
  const denied = await consentDenied(access.account.user_id);
  if (denied) return denied;
  const body = await readFields(req, 4_000);
  if (body instanceof Response) return body;
  const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
  try {
    let query = asPerson(access.token).from("push_subscriptions").delete().eq("user_id", access.account.user_id);
    if (endpoint) query = query.eq("endpoint", endpoint);
    const { error } = await query;
    if (error) throw error;
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail(503, "try_again");
  }
}
