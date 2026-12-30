import { NextResponse } from "next/server";
import { readEmail, sendReset, tooMany, tooManyFromVisitor } from "@/lib/server/account";
import { accountsReady } from "@/lib/server/env";
import { fail, readFields, visitorIp } from "@/lib/server/request";

/** Emails a link for choosing a new password. The answer is the same whether or not the account exists. */
export async function POST(req: Request) {
  const body = await readFields(req, 1_000);
  if (body instanceof Response) return body;
  if (!accountsReady()) return fail(503, "not_open");
  const email = readEmail(body.email);
  if (!email) return fail(400, "bad_email");
  try {
    if (await tooManyFromVisitor(req, "forgot", 5, 3600)) return fail(429, "slow_down");
    // Supabase sends one email a minute to an address it knows. Counting that here first keeps the answer the same for one it doesn't.
    if (await tooMany("forgot-minute", email, 1, 60)) return fail(429, "slow_down");
    if (await tooMany("forgot-email", email, 5, 3600)) return fail(429, "slow_down");
    const sent = await sendReset(email, visitorIp(req));
    if (sent === "slow_down") return fail(429, "email_busy");
    if (sent === "failed") return fail(502, "email_failed");
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Password reset failed");
    return fail(502, "try_again");
  }
}
