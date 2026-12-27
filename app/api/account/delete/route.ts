import { NextResponse } from "next/server";
import { currentSession, endSession } from "@/lib/server/account";
import { deleteOwnedAccount, deletionBlockedBySubscription } from "@/lib/server/deleteAccount";
import { fail, limited, readFields } from "@/lib/server/request";

export const runtime = "nodejs";

/**
 * Deletes the signed-in person's app data and auth user. Body: { confirm: "DELETE", reason?: string }.
 * The user id comes from the session cookie, never from the body. Stripe records stay for taxes.
 */
export async function POST(req: Request) {
  if (limited(req, "delete", 5)) return fail(429, "slow_down");
  const body = await readFields(req, 400);
  if (body instanceof Response) return body;
  if (body.confirm !== "DELETE") return fail(400, "not_confirmed");

  const session = await currentSession();
  if (session === "unreachable") return fail(503, "try_again");
  if (!session) return fail(401, "signed_out");

  if (deletionBlockedBySubscription(session.account)) {
    return NextResponse.json({ code: "active_subscription" }, { status: 409, headers: { "Cache-Control": "no-store" } });
  }

  try {
    await deleteOwnedAccount(session.account.user_id, body.reason);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not delete the account");
    return fail(502, "delete_failed");
  }
  await endSession();
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
