import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { creatorCode, REF_COOKIE } from "@/lib/referral";
import { readEmail, readPassword, signUp, tooManyFromVisitor } from "@/lib/server/account";
import { accountsReady } from "@/lib/server/env";
import { fail, readFields, visitorIp } from "@/lib/server/request";

/** Makes an account and signs in at once. No email has to be confirmed. */
export async function POST(req: Request) {
  const body = await readFields(req, 1_000);
  if (body instanceof Response) return body;
  if (!accountsReady()) return fail(503, "not_open");
  const email = readEmail(body.email);
  if (!email) return fail(400, "bad_email");
  const password = readPassword(body.password);
  if (!password) return fail(400, "bad_password");
  try {
    if (await tooManyFromVisitor(req, "signup", 10, 3600)) return fail(429, "slow_down");
    const ref = creatorCode((await cookies()).get(REF_COOKIE)?.value);
    const made = await signUp(email, password, visitorIp(req), ref ? { ref } : undefined);
    if (made === "taken") return fail(409, "email_taken");
    if (made === "weak") return fail(400, "bad_password");
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Sign-up failed");
    return fail(502, "try_again");
  }
}
