import { NextResponse } from "next/server";
import { DEFAULT_BILLING } from "@/lib/config";
import { isPaid, needsCard, refreshBilling, TEST_STATUS } from "@/lib/server/access";
import { currentAccount, updateAccount } from "@/lib/server/account";
import { accountsReady, siteUrl, stripeKey, stripePriceId, testCheckout } from "@/lib/server/env";
import { fail, limited, readFields } from "@/lib/server/request";
import { closeCheckout, createCheckout, createCustomer, openCheckout, portalUrl, stripeId } from "@/lib/server/stripe";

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
      await updateAccount(signedIn.id, { subscription_status: TEST_STATUS, billing_plan: plan });
      return to("/success");
    }
    // Nobody gets a second subscription while they still have one, or when they paid but never came back.
    const account = await refreshBilling(signedIn);
    if (account === "unreachable") return fail(502, "checkout_failed");
    if (isPaid(account)) return to("/today");
    let customer = stripeId(account.stripe_customer);
    if (customer && needsCard(account)) return to(await portalUrl(customer, `${site}/account`));

    // One payment page per account, so two tabs or devices cannot both be paid.
    if (account.checkout) {
      const open = await openCheckout(account.checkout);
      if (open === "unreachable") return fail(502, "checkout_failed");
      if (open?.plan === plan) return to(open.url);
      if (open) await closeCheckout(account.checkout); // they changed their mind between yearly and monthly
    }
    if (!customer) {
      const saved = await createCustomer(account.id, account.email);
      // Saved before anything can be paid, so the webhook always finds the account.
      await updateAccount(account.id, { stripe_customer: saved });
      customer = stripeId(saved)!;
    }
    const { url, id } = await createCheckout({ site, plan, price, userId: account.id, customer, previous: account.checkout ?? "" });
    if (!(await updateAccount(account.id, { checkout: id }))) {
      await closeCheckout(id); // the account was deleted in the meantime
      return fail(401, "signed_out");
    }
    return to(url);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Checkout failed");
    return fail(502, "checkout_failed");
  }
}
