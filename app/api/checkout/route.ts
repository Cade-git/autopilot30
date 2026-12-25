import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { DEFAULT_BILLING } from "@/lib/config";
import {
  ACCESS_COOKIE, ACCESS_MAX_AGE, checkAccess, CHECKOUT_COOKIE, CHECKOUT_MAX_AGE, cookieOptions, hashNonce, newNonce,
  ownedSubscription, readCheckout, redeemCheckout, sameText, TEST_PURCHASE,
} from "@/lib/server/access";
import { accessSecret, siteUrl, stripeKey, stripePriceId, testCheckout } from "@/lib/server/env";
import { fail, fromOurSite, limited, readBody } from "@/lib/server/request";
import { closeCheckout, createCheckout, getCheckout, portalUrl } from "@/lib/server/stripe";

/** Starts a subscription ({ interval: "yearly" | "monthly" }) and returns the address to send the buyer to. */
export async function POST(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  const jar = await cookies();
  if (limited(req, "checkout", 10)) return fail(429, "slow_down");
  // An empty request means the default. Anything unclear is refused: never guess what to charge.
  const body = await readBody(req, 200);
  if (body === null) return fail(413, "too_large");
  let plan: unknown = DEFAULT_BILLING;
  try {
    const sent = (body ? JSON.parse(body) : {}) as Record<string, unknown> | null;
    if (sent && Object.keys(sent).length) plan = sent.interval;
  } catch {
    return fail(400, "bad_request");
  }
  if (plan !== "yearly" && plan !== "monthly") return fail(400, "bad_interval");

  const cookie = jar.get(ACCESS_COOKIE)?.value;
  const { paid, purchase } = await checkAccess(cookie);
  if (paid && purchase === TEST_PURCHASE) return NextResponse.json({ url: "/success" });

  const site = siteUrl();
  const price = stripePriceId(plan);
  const live = !!stripeKey() && !!site && !!price;
  // Never take money that could not be turned into access.
  if (!accessSecret() || (!live && !testCheckout())) return fail(503, "not_open");

  const started = readCheckout(jar.get(CHECKOUT_COOKIE)?.value);
  const nonce = started?.nonce ?? newNonce(); // two open tabs share one
  const remember = (id: string) => jar.set(CHECKOUT_COOKIE, `${nonce}.${id}`, cookieOptions(CHECKOUT_MAX_AGE));

  if (!live) {
    remember(TEST_PURCHASE);
    return NextResponse.json({ url: "/api/checkout/return?session_id=test" });
  }
  try {
    // Nobody gets a second subscription while they still have one.
    const owned = await ownedSubscription(cookie);
    if (owned === "unreachable") return paid ? NextResponse.json({ url: "/success" }) : fail(502, "checkout_failed");
    if (owned?.valid) return NextResponse.json({ url: "/success" });
    if (owned?.needsPayment) return NextResponse.json({ url: await portalUrl(owned, `${site}/progress`) });

    // Someone who paid but closed the tab before coming back must not be charged again.
    if (started?.id) {
      const earlier = await getCheckout(started.id); // read once, so a payment cannot slip in between two reads
      if (earlier === "unreachable") return fail(502, "checkout_failed");
      const redeemed = redeemCheckout(earlier, nonce);
      if (redeemed === "retry") return fail(502, "checkout_failed");
      if (redeemed !== "unpaid") {
        jar.set(ACCESS_COOKIE, redeemed.token, cookieOptions(ACCESS_MAX_AGE));
        return NextResponse.json({ url: "/success" });
      }
      if (earlier && sameText(earlier.browser, hashNonce(nonce))) {
        if (earlier.subscription?.needsPayment) return NextResponse.json({ url: await portalUrl(earlier.subscription, `${site}/progress`) });
        // One payment page per browser, so two tabs cannot both be paid.
        if (earlier.openUrl && earlier.plan === plan) return NextResponse.json({ url: earlier.openUrl });
        if (earlier.openUrl) await closeCheckout(started.id); // they changed their mind between yearly and monthly
      }
    }
    const { url, id } = await createCheckout({ site, plan, price, nonceHash: hashNonce(nonce), previous: started?.id ?? "" });
    remember(id);
    return NextResponse.json({ url });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Checkout failed");
    return fail(502, "checkout_failed");
  }
}
