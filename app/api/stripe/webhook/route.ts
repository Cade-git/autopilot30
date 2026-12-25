import { NextResponse } from "next/server";
import { webhookSecret } from "@/lib/server/env";
import { fail, readBody } from "@/lib/server/request";
import { validSignature } from "@/lib/server/stripe";

/**
 * Accepts only events signed by Stripe. Access does not depend on it (see lib/server/access.ts);
 * this is where to record purchases once there is a database.
 */
export async function POST(req: Request) {
  const secret = webhookSecret();
  if (!secret) return fail(503, "not_open");
  const body = await readBody(req, 256_000);
  if (body === null) return fail(413, "too_large");
  if (!validSignature(body, req.headers.get("stripe-signature"), secret)) return fail(400, "bad_signature");
  return NextResponse.json({ received: true });
}
