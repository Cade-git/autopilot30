import { NextResponse } from "next/server";
import { consentProblem } from "@/lib/consentVersion";
import { readEmail, readPassword, signUp, tooManyFromVisitor } from "@/lib/server/account";
import { consentProof } from "@/lib/server/consent";
import { accountsReady } from "@/lib/server/env";
import { fail, readFields, visitorIp } from "@/lib/server/request";

/** Makes an account and signs in at once. No email has to be confirmed. The body must say what was agreed to: { agreed: true, consentVersion }. */
export async function POST(req: Request) {
  const body = await readFields(req, 1_000);
  if (body instanceof Response) return body;
  if (!accountsReady()) return fail(503, "not_open");
  const email = readEmail(body.email);
  if (!email) return fail(400, "bad_email");
  const password = readPassword(body.password);
  if (!password) return fail(400, "bad_password");
  const problem = consentProblem(body);
  if (problem) return fail(problem === "not_agreed" ? 400 : 409, problem);
  try {
    if (await tooManyFromVisitor(req, "signup", 10, 3600)) return fail(429, "slow_down");
    const ref = typeof body.ref === "string" ? body.ref : undefined;
    const utm_source = typeof body.utm_source === "string" ? body.utm_source : undefined;
    const made = await signUp(email, password, visitorIp(req), consentProof(req), ref || utm_source ? { ref, utm_source } : undefined);
    if (made === "taken") return fail(409, "email_taken");
    if (made === "weak") return fail(400, "bad_password");
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Sign-up failed");
    return fail(502, "try_again");
  }
}
