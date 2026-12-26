import { NextResponse } from "next/server";
import { readBillingEvent, recordBilling } from "@/lib/server/billing";
import { webhookSecret } from "@/lib/server/env";
import { fail, readBody } from "@/lib/server/request";
import { validSignature } from "@/lib/server/stripe";

/**
 * Accepts only events signed by Stripe: checkout.session.completed, customer.subscription.updated,
 * customer.subscription.deleted and invoice.payment_failed. Access does not depend on them.
 */
export async function POST(req: Request) {
  const secret = webhookSecret();
  if (!secret) return fail(503, "not_open");
  const body = await readBody(req, 256_000);
  if (body === null) return fail(413, "too_large");
  if (!validSignature(body, req.headers.get("stripe-signature"), secret)) return fail(400, "bad_signature");
  let event: unknown;
  try {
    event = JSON.parse(body);
  } catch {
    return fail(400, "bad_request");
  }
  const change = readBillingEvent(event);
  if (change) recordBilling(change);
  // Always accept the rest, or Stripe keeps sending them.
  return NextResponse.json({ received: true });
}
