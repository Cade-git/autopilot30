import { NextResponse } from "next/server";
import { readEmail, readPassword, signIn, tooManyFromVisitor } from "@/lib/server/account";
import { accountsReady } from "@/lib/server/env";
import { fail, readFields } from "@/lib/server/request";
import { createUser } from "@/lib/server/supabase";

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
    const made = await createUser(email, password);
    if ("error" in made) {
      if (made.error === "email_exists" || made.error === "user_already_exists") return fail(409, "email_taken");
      if (made.error === "weak_password") return fail(400, "bad_password");
      throw new Error(`Supabase refused a new account: ${made.error}`);
    }
    await signIn(made.user, 0); // a new account starts at 0
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Sign-up failed");
    return fail(502, "try_again");
  }
}
