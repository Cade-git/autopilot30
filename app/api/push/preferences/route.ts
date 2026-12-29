import { NextResponse } from "next/server";
import { DEFAULT_PUSH_PREFERENCES, normalizePushPreferences, pushPreferencesRow } from "@/lib/logic/pushSchedule";
import { checkAccess } from "@/lib/server/access";
import { consentDenied } from "@/lib/server/consent";
import { fail, flooded, fromOurSite, readFields, tooFast } from "@/lib/server/request";
import { asPerson } from "@/lib/server/supabase";
import { pushTestAllowed } from "@/lib/server/webpush";

export const runtime = "nodejs";

export async function GET() {
  const access = await checkAccess();
  if (access === "unreachable") return fail(503, "try_again");
  if (!access.account || !access.token) return fail(401, "signed_out");
  const denied = await consentDenied(access.account.user_id);
  if (denied) return denied;
  try {
    const { data, error } = await asPerson(access.token).from("notification_preferences").select("*").eq("user_id", access.account.user_id).maybeSingle();
    if (error) throw error;
    return NextResponse.json(
      { preferences: data ? normalizePushPreferences(data) : DEFAULT_PUSH_PREFERENCES, canTest: pushTestAllowed() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ preferences: DEFAULT_PUSH_PREFERENCES }, { headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  if (flooded(req, "push-prefs", 40)) return fail(429, "slow_down");
  const access = await checkAccess();
  if (access === "unreachable") return fail(503, "try_again");
  if (!access.account || !access.token) return fail(401, "signed_out");
  if (tooFast("push-prefs", access.account.user_id, 40)) return fail(429, "slow_down");
  const denied = await consentDenied(access.account.user_id);
  if (denied) return denied;
  const body = await readFields(req, 4_000);
  if (body instanceof Response) return body;
  const preferences = normalizePushPreferences(body);
  try {
    const { error } = await asPerson(access.token).from("notification_preferences").upsert({
      user_id: access.account.user_id,
      ...pushPreferencesRow(preferences),
    });
    if (error) throw error;
    return NextResponse.json({ ok: true, preferences }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail(503, "try_again");
  }
}
