import { isPaid, refreshBilling } from "@/lib/server/access";
import { currentAccount } from "@/lib/server/account";
import { flooded, redirectTo, tooFast } from "@/lib/server/request";

/** Stripe sends the buyer here. Opening it proves nothing: the account's subscription is looked up. */
export async function GET(req: Request) {
  if (flooded(req, "return", 30)) return redirectTo("/?checkout=retry#price");
  const signedIn = await currentAccount();
  if (!signedIn) return redirectTo("/login");
  if (signedIn !== "unreachable" && tooFast("return", signedIn.user_id, 30)) return redirectTo("/?checkout=retry#price");
  const account = signedIn === "unreachable" ? signedIn : await refreshBilling(signedIn);
  if (account === "unreachable") return redirectTo("/?checkout=retry#price");
  return redirectTo(isPaid(account) ? "/success" : "/?checkout=unpaid#price");
}
