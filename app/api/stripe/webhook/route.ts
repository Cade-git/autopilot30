import { NextResponse } from "next/server";

/**
 * STUB. To go live: verify the `stripe-signature` header against STRIPE_WEBHOOK_SECRET using
 * the raw body (`await req.text()`), then record the purchase on `checkout.session.completed`.
 */
export async function POST() {
  return NextResponse.json({ received: true });
}
