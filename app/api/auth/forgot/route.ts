import { NextResponse } from "next/server";
import { readEmail, tooMany, tooManyFromVisitor } from "@/lib/server/account";
import { accountsReady } from "@/lib/server/env";
import { fail, readFields, visitorIp } from "@/lib/server/request";
import { sendReset } from "@/lib/server/supabase";

/** Emails a link for choosing a new password. The answer is the same whether or not the account exists. */
export async function POST(req: Request) {
  const body = await readFields(req, 1_000);
  if (body instanceof Response) return body;
  if (!accountsReady()) return fail(503, "not_open");
  const email = readEmail(body.email);
  if (!email) return fail(400, "bad_email");
  try {
    if (await tooManyFromVisitor(req, "forgot", 5, 3600)) return fail(429, "slow_down");
    if (!(await tooMany("forgot-email", email, 5, 3600)) && !(await sendReset(email, visitorIp(req)))) {
      console.error("Supabase could not send a password reset email");
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Password reset failed");
    return fail(502, "try_again");
  }
}
