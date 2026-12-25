import { NextResponse } from "next/server";

/**
 * STUB. To go live: create a Stripe Checkout Session here (mode "payment", one line item)
 * and return its `url`. The landing page already redirects to whatever URL this returns.
 */
export async function POST() {
  return NextResponse.json({ url: "/success?demo_checkout=1" });
}
