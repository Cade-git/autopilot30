import { NextResponse } from "next/server";
import { checkAccess } from "@/lib/server/access";
import { consentDenied } from "@/lib/server/consent";
import { fail, limited, overLimit, readFields } from "@/lib/server/request";
import { asPerson } from "@/lib/server/supabase";
import { isEntry } from "@/lib/storage/validate";

/**
 * Saves a device's changes to the signed-in account and returns what other devices changed.
 * Body: { user, since, changes }. With the paywall on, lapsed subscribers can read what they logged but not add to it.
 */
export async function POST(req: Request) {
  if (limited(req, "sync", 240)) return fail(429, "slow_down");
  const body = await readFields(req, 300_000);
  if (body instanceof Response) return body;
  const access = await checkAccess();
  if (access === "unreachable") return fail(503, "try_again");
  const { account, paid, token } = access;
  if (!account || !token) return fail(401, "signed_out");
  const denied = await consentDenied(account.user_id);
  if (denied) return denied;
  // Another tab may have switched accounts. One person's log must never land in another's.
  if (body.user !== account.user_id) return fail(409, "other_account");
  if (overLimit(`sync|${account.user_id}`, 120)) return fail(429, "slow_down");

  const { since, changes } = body;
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
    const { data, error } = await asPerson(token).rpc("sync_my_data", { p_since: since, p_changes: changes });
    if (error) throw new Error(`Database sync_my_data failed: ${error.message}`);
    const result = data as { rev: number; entries: Record<string, unknown> } | null;
    return result ? NextResponse.json(result, { headers: { "Cache-Control": "no-store" } }) : fail(401, "signed_out");
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Sync failed");
    return fail(503, "try_again");
  }
}
