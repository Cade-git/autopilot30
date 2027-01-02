import { NextResponse } from "next/server";
import { DEFAULT_PUSH_PREFERENCES, LATER_PUSH_COLUMNS, missingPreferences, normalizePushPreferences, preferenceOf, pushPreferencesRow } from "@/lib/logic/pushSchedule";
import { checkAccess } from "@/lib/server/access";
import { consentDenied, readConsent } from "@/lib/server/consent";
import { tooManyShared } from "@/lib/server/account";
import { fail, flooded, fromOurSite, logFailure, readFields, tooFast } from "@/lib/server/request";
import { asPerson } from "@/lib/server/supabase";
import { pushTestAllowed } from "@/lib/server/webpush";

export const runtime = "nodejs";

export async function GET() {
  const access = await checkAccess(readConsent);
  if (access === "unreachable") return fail(503, "try_again");
  if (!access.account || !access.token) return fail(401, "signed_out");
  const denied = await consentDenied(access.account.user_id);
  if (denied) return denied;
  try {
    const { data, error } = await asPerson(access.token).from("notification_preferences").select("*").eq("user_id", access.account.user_id).maybeSingle();
    if (error) throw error;
    return NextResponse.json(
      { preferences: data ? normalizePushPreferences(data) : DEFAULT_PUSH_PREFERENCES, saved: !!data, held: data ? missingPreferences(data) : [], canTest: pushTestAllowed() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    logFailure("Could not read reminder settings", error);
    // Never the defaults: the device would take them for the person's own choices and overwrite those.
    return fail(503, "try_again");
  }
}

export async function POST(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  if (flooded(req, "push-prefs", 40)) return fail(429, "slow_down");
  const access = await checkAccess(readConsent);
  if (access === "unreachable") return fail(503, "try_again");
  if (!access.account || !access.token) return fail(401, "signed_out");
  if (tooFast("push-prefs", access.account.user_id, 40) || (await tooManyShared("push-prefs", access.account.user_id, 40))) return fail(429, "slow_down");
  const denied = await consentDenied(access.account.user_id);
  if (denied) return denied;
  const body = await readFields(req, 4_000);
  if (body instanceof Response) return body;
  const preferences = normalizePushPreferences(body);
  try {
    const table = asPerson(access.token).from("notification_preferences");
    let row: Record<string, unknown> = { user_id: access.account.user_id, ...pushPreferencesRow(preferences) };
    let { error } = await table.upsert(row);
    // A later migration has not been applied yet: everything else still saves, and the app keeps what is named in `held`.
    const held: string[] = [];
    for (const columns of LATER_PUSH_COLUMNS) {
      if (error?.code !== "PGRST204") break;
      held.push(...columns.map(preferenceOf));
      row = Object.fromEntries(Object.entries(row).filter(([column]) => !columns.includes(column)));
      ({ error } = await table.upsert(row));
    }
    if (error) throw error;
    return NextResponse.json({ ok: true, preferences, held }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logFailure("Could not save reminder settings", error);
    return fail(503, "try_again");
  }
}
