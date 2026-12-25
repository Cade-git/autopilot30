import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { calcTargets } from "@/lib/calc";
import { generatePlan } from "@/lib/plan";
import { readPlanInput } from "@/lib/planRequest";
import { ACCESS_COOKIE, checkAccess, TEST_PURCHASE } from "@/lib/server/access";
import { fail, fromOurSite, limited, overLimit, readBody } from "@/lib/server/request";
import { claimPlan, getPurchase } from "@/lib/server/stripe";

/** Personal plans are built here, for buyers only. Answers are used once and never stored. */
export async function POST(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  const { paid, purchase: id } = await checkAccess((await cookies()).get(ACCESS_COOKIE)?.value);
  if (!paid || !id) return fail(402, "not_paid");
  if (limited(req, "plan", 30)) return fail(429, "slow_down");

  const body = await readBody(req, 2_000);
  if (body === null) return fail(413, "too_large");
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return fail(400, "bad_request");
  }
  const input = readPlanInput(json);
  if (!input) return fail(400, "bad_request");

  if (overLimit(`plan|${id}`, 10)) return fail(429, "slow_down");
  // Ask Stripe every time, not just daily: refunds stop new plans at once, and one purchase
  // cannot supply a crowd by passing its cookie around.
  if (id !== TEST_PURCHASE) {
    const purchase = await getPurchase(id);
    if (purchase !== "unreachable") {
      if (!purchase?.valid) return fail(402, "not_paid");
      if (purchase.paymentId && !(await claimPlan(purchase.paymentId, purchase.plansMade))) return fail(403, "plan_limit");
    }
  }
  return NextResponse.json(
    { targets: calcTargets(input), plan: generatePlan(input) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
