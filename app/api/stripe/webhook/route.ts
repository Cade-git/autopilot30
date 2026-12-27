import { NextResponse } from "next/server";
import { applyBillingEvent } from "@/lib/server/billing";
import { applyCreatorEvent } from "@/lib/server/creators";
import { webhookSecret } from "@/lib/server/env";
import { fail, limited, readBody } from "@/lib/server/request";
import { validSignature } from "@/lib/server/stripe";

/**
 * Accepts only events signed by Stripe: checkout.session.completed, customer.subscription.updated,
 * customer.subscription.deleted and invoice.payment_failed bring an account up to date. checkout.session.completed,
 * invoice.paid, charge.refunded and charge.dispute.closed go into the creator ledger.
 */
export async function POST(req: Request) {
  // Far above what Stripe sends us, and Stripe repeats whatever was refused.
  if (limited(req, "stripe", 600)) return fail(429, "slow_down");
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
  // Any other answer than success makes Stripe send the event again later.
  if (!(await applyBillingEvent(event)) || !(await applyCreatorEvent(event))) return fail(503, "try_again");
  return NextResponse.json({ received: true });
}
