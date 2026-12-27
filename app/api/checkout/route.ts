import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { DEFAULT_BILLING } from "@/lib/config";
import { creatorCode, REF_COOKIE } from "@/lib/referral";
import { isPaid, needsCard, refreshBilling, TEST_STATUS } from "@/lib/server/access";
import { currentAccount, updateAccount } from "@/lib/server/account";
import { accountsReady, liveKey, siteUrl, stripeKey, stripePriceId, testCheckout } from "@/lib/server/env";
import { fail, limited, readFields } from "@/lib/server/request";
import { closeCheckout, createCheckout, createCustomer, customerId, openCheckout, portalUrl } from "@/lib/server/stripe";

const to = (url: string) => NextResponse.json({ url }, { headers: { "Cache-Control": "no-store" } });

/**
 * Starts a subscription ({ interval: "yearly" | "monthly" }) and returns the address to send the buyer to.
 * Somebody who isn't signed in goes to the sign-up page first, which then continues here.
 */
export async function POST(req: Request) {
  if (limited(req, "checkout", 10)) return fail(429, "slow_down");
  const body = await readFields(req, 200);
  if (body instanceof Response) return body;
  // An empty request means the default. Anything unclear is refused: never guess what to charge.
  const plan = Object.keys(body).length ? body.interval : DEFAULT_BILLING;
  if (plan !== "yearly" && plan !== "monthly") return fail(400, "bad_interval");

  const site = siteUrl();
  const price = stripePriceId(plan);
  const live = !!stripeKey() && !!site && !!price;
  // Never take money that could not be turned into access.
  if (!accountsReady() || (!live && !testCheckout())) return fail(503, "not_open");

  const signedIn = await currentAccount();
  if (signedIn === "unreachable") return fail(502, "checkout_failed");
  if (!signedIn) return to(`/login?next=${plan}`);
  try {
    if (!live) {
      await updateAccount(signedIn.user_id, { status: TEST_STATUS, plan_interval: plan });
      return to("/success");
    }
    // Nobody gets a second subscription while they still have one, or when they paid but never came back.
    const account = await refreshBilling(signedIn);
    if (account === "unreachable") return fail(502, "checkout_failed");
    if (isPaid(account)) return to("/today");
    const creator = creatorCode((await cookies()).get(REF_COOKIE)?.value);
    let customer = customerId(account);
    if (customer && needsCard(account)) return to(await portalUrl(customer, `${site}/account`));

    // One payment page per account, so two tabs or devices cannot both be paid.
    if (account.checkout_session_id) {
      const open = await openCheckout(account.checkout_session_id);
      if (open === "unreachable") return fail(502, "checkout_failed");
      if (open?.plan === plan && (!creator || open.creator === creator)) return to(open.url);
      // They changed their mind between yearly and monthly, or came back through another creator's link.
      if (open) await closeCheckout(account.checkout_session_id);
    }
    if (!customer) {
      customer = await createCustomer(account.user_id, account.email);
      // Saved before anything can be paid, so the webhook always finds the account.
      await updateAccount(account.user_id, { stripe_customer_id: customer, livemode: liveKey(), stripe_subscription_id: null, status: null });
    }
    const { url, id } = await createCheckout({ site, plan, price, userId: account.user_id, customer, previous: account.checkout_session_id ?? "", creator });
    if (!(await updateAccount(account.user_id, { checkout_session_id: id }))) {
      await closeCheckout(id); // the account was deleted in the meantime
      return fail(401, "signed_out");
    }
    return to(url);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Checkout failed");
    return fail(502, "checkout_failed");
  }
}
