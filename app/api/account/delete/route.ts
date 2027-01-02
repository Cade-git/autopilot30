import { NextResponse } from "next/server";
import { currentSession, deleteUser, endOtherSessions, endSession, tooManyShared } from "@/lib/server/account";
import { fail, flooded, readFields, tooFast } from "@/lib/server/request";
import { billingProvider } from "@/lib/server/billingProvider";
import { isRunning } from "@/lib/server/subscription";

/** Ends the subscription and every sign-in, then deletes the account and everything logged. Other devices find out through /api/access. There is no way back. Body: { confirm: "DELETE" }. */
export async function POST(req: Request) {
  if (flooded(req, "delete", 5)) return fail(429, "slow_down");
  const body = await readFields(req, 200);
  if (body instanceof Response) return body;
  if (body.confirm !== "DELETE") return fail(400, "not_confirmed");
  const session = await currentSession();
  if (session === "unreachable") return fail(503, "try_again");
  if (!session) return fail(401, "signed_out");
  const { account, token } = session;
  if (tooFast("delete", account.user_id, 5) || (await tooManyShared("delete", account.user_id, 5))) return fail(429, "slow_down");
  try {
    // First, so that nobody is ever charged for an account that is gone.
    const provider = billingProvider(account);
    // An app store keeps charging whatever we do; the delete sheet says so.
    if (provider?.ready()) await provider.endNow(account);
    else if (provider?.endsWithAccount && isRunning(account)) return fail(409, "subscription_running");
    await endOtherSessions(token);
    if (!(await deleteUser(account.user_id))) throw new Error("Supabase could not delete the account");
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not delete the account");
    return fail(502, "delete_failed");
  }
  await endSession();
  return NextResponse.json({ ok: true });
}
