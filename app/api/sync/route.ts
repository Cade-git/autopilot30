import { NextResponse } from "next/server";
import { checkAccess } from "@/lib/server/access";
import { consentDenied, readConsent } from "@/lib/server/consent";
import { tooManyShared } from "@/lib/server/account";
import { fail, flooded, readFields, tooFast } from "@/lib/server/request";
import { asPerson } from "@/lib/server/supabase";
import { loadLibrary } from "@/lib/server/library";
import { isLatestKey, isNewerKey } from "@/lib/sync";
import { isEntry } from "@/lib/storage/validate";

/** PostgREST's code for a function the database doesn't have: migration 111 has not been applied yet. */
const NO_SUCH_FUNCTION = "PGRST202";
/** Postgres refuses a kind of value it doesn't know yet: the migration that adds it has not been applied. */
const CHECK_FAILED = "23514";
/** The only entries isEntry looks up in the meal library. */
const namesMeals = (key: string) => key.startsWith("meal:") || key === "favorites";

/**
 * Saves a device's changes to the signed-in account and returns what other devices changed.
 * Body: { user, since, changes, v }. v: 2 says the app knows food at home, portions and eating styles. With the paywall on, lapsed subscribers can read what they logged but not add to it.
 */
export async function POST(req: Request) {
  if (flooded(req, "sync", 120)) return fail(429, "slow_down");
  const body = await readFields(req, 300_000);
  if (body instanceof Response) return body;
  const access = await checkAccess(readConsent);
  if (access === "unreachable") return fail(503, "try_again");
  const { account, paid, token } = access;
  if (!account || !token) return fail(401, "signed_out");
  const { since, changes } = body;
  const mine = body.user === account.user_id;
  const [denied, tooMany] = await Promise.all([
    consentDenied(account.user_id),
    mine && (tooFast("sync", account.user_id, 120) || tooManyShared("sync", account.user_id, 120)),
    // Meal ids are checked against the library. A glass of water or a weigh-in must not wait for it.
    changes && typeof changes === "object" && Object.keys(changes).some(namesMeals) ? loadLibrary() : null,
  ]);
  if (denied) return denied;
  // Another tab may have switched accounts. One person's log must never land in another's.
  if (!mine) return fail(409, "other_account");
  if (tooMany) return fail(429, "slow_down");

  if (!Number.isSafeInteger(since) || (since as number) < 0) return fail(400, "bad_request");
  if (typeof changes !== "object" || changes === null || Array.isArray(changes)) return fail(400, "bad_request");
  const entries = Object.entries(changes);
  if (entries.length && !paid) return fail(402, "not_paid");
  if (entries.length > 3_000) return fail(400, "bad_request");
  const bad = entries.find(([k, v]) => !isEntry(k, v));
  if (bad) {
    return NextResponse.json({ error: "bad_entry", key: bad[0] }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
  try {
    // As the signed-in person, so the database itself refuses anybody else's rows.
    const person = asPerson(token);
    const known = Object.fromEntries(entries.filter(([key]) => !isNewerKey(key)));
    const newer = Object.fromEntries(entries.filter(([key]) => isNewerKey(key)));
    let held: string[] = [];
    let { data, error } = body.v === 2
      ? await person.rpc("sync_my_data_v2", { p_since: since, p_changes: known, p_food: newer })
      : await person.rpc("sync_my_data", { p_since: since, p_changes: known });
    if (body.v === 2 && error?.code === CHECK_FAILED && Object.keys(newer).some(isLatestKey)) {
      held = Object.keys(newer).filter(isLatestKey);
      ({ data, error } = await person.rpc("sync_my_data_v2", { p_since: since, p_changes: known, p_food: Object.fromEntries(Object.entries(newer).filter(([key]) => !isLatestKey(key))) }));
    }
    if (body.v === 2 && error?.code === NO_SUCH_FUNCTION) {
      // Everything else still saves. The app keeps these on the device and offers them again next time.
      held = Object.keys(newer);
      ({ data, error } = await person.rpc("sync_my_data", { p_since: since, p_changes: known }));
    }
    if (error) throw new Error(`Database sync failed: ${error.message}`);
    const result = data as { rev: number; entries: Record<string, unknown> } | null;
    return result ? NextResponse.json(held.length ? { ...result, held } : result, { headers: { "Cache-Control": "no-store" } }) : fail(401, "signed_out");
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Sync failed");
    return fail(503, "try_again");
  }
}
