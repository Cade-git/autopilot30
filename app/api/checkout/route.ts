import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ACCESS_COOKIE, ACCESS_MAX_AGE, canMakePlans, checkAccess, CHECKOUT_COOKIE, CHECKOUT_MAX_AGE, cookieOptions, hashNonce, newNonce,
  openCheckout, readCheckout, redeem,
} from "@/lib/server/access";
import { accessSecret, siteUrl, stripeKey, testCheckout } from "@/lib/server/env";
import { fail, fromOurSite, limited } from "@/lib/server/request";
import { createCheckout } from "@/lib/server/stripe";

/** Starts a purchase and returns the address to send the buyer to. */
export async function POST(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  const jar = await cookies();
  if (limited(req, "checkout", 10)) return fail(429, "slow_down");
  // Buying again is only for people whose purchase was refunded or has no plans left.
  const { paid, purchase: owned } = await checkAccess(jar.get(ACCESS_COOKIE)?.value);
  if (paid && owned && (await canMakePlans(owned))) return NextResponse.json({ url: "/success" });

  const site = siteUrl();
  const live = !!stripeKey() && !!site;
  // Never take money that could not be turned into access.
  if (!accessSecret() || (!live && !testCheckout())) return fail(503, "not_open");

  const started = readCheckout(jar.get(CHECKOUT_COOKIE)?.value);
  const nonce = started?.nonce ?? newNonce(); // two open tabs share one
  const remember = (id: string) => jar.set(CHECKOUT_COOKIE, `${nonce}.${id}`, cookieOptions(CHECKOUT_MAX_AGE));

  if (!live) {
    remember("test");
    return NextResponse.json({ url: "/api/checkout/return?session_id=test" });
  }
  try {
    // Someone who paid but closed the tab before coming back must not be charged again.
    if (started?.id) {
      const earlier = await redeem(started.id, nonce);
      if (earlier === "retry") return fail(502, "checkout_failed");
      if (earlier !== "unpaid" && (await canMakePlans(started.id))) {
        jar.set(ACCESS_COOKIE, earlier.token, cookieOptions(ACCESS_MAX_AGE));
        return NextResponse.json({ url: "/success" });
      }
      // One payment page per browser, so two tabs cannot both be paid.
      const open = await openCheckout(started.id, nonce);
      if (open) return NextResponse.json({ url: open });
    }
    const { url, id } = await createCheckout(site, hashNonce(nonce));
    remember(id);
    return NextResponse.json({ url });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Checkout failed");
    return fail(502, "checkout_failed");
  }
}
