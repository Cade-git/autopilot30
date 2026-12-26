import { NextResponse } from "next/server";
import { currentAccount, endSession } from "@/lib/server/account";
import { fail, limited, readFields } from "@/lib/server/request";
import { endBilling, stripeId } from "@/lib/server/stripe";
import { deleteUser } from "@/lib/server/supabase";

/** Ends the subscription, then deletes the account and everything logged. There is no way back. Body: { confirm: "DELETE" }. */
export async function POST(req: Request) {
  if (limited(req, "delete", 5)) return fail(429, "slow_down");
  const body = await readFields(req, 200);
  if (body instanceof Response) return body;
  if (body.confirm !== "DELETE") return fail(400, "not_confirmed");
  const account = await currentAccount();
  if (account === "unreachable") return fail(503, "try_again");
  if (!account) return fail(401, "signed_out");
  try {
    // First, so that nobody is ever charged for an account that is gone.
    const customer = stripeId(account.stripe_customer);
    if (customer) await endBilling(customer);
    if (!(await deleteUser(account.id))) throw new Error("Supabase could not delete the account");
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not delete the account");
    return fail(502, "delete_failed");
  }
  await endSession();
  return NextResponse.json({ ok: true });
}
