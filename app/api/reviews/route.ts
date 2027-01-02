import { NextResponse } from "next/server";
import { parseReviewSubmission } from "@/lib/review/comment";
import { checkAccess } from "@/lib/server/access";
import { consentDenied } from "@/lib/server/consent";
import { tooManyShared } from "@/lib/server/account";
import { fail, flooded, fromOurSite, logFailure, readFields, tooFast } from "@/lib/server/request";
import { asPerson } from "@/lib/server/supabase";

export const runtime = "nodejs";

/** Saves one signed-in person's review. Uses their session, so row level security applies. */
export async function POST(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  if (flooded(req, "reviews", 8)) return fail(429, "slow_down");
  const access = await checkAccess();
  if (access === "unreachable") return fail(503, "try_again");
  if (!access.account || !access.token) return fail(401, "signed_out");
  const denied = await consentDenied(access.account.user_id);
  if (denied) return denied;
  if (tooFast("reviews", access.account.user_id, 8) || (await tooManyShared("reviews", access.account.user_id, 8))) return fail(429, "slow_down");
  const body = await readFields(req, 2_000);
  if (body instanceof Response) return body;
  const review = parseReviewSubmission(body);
  if (!review) return fail(400, "bad_request");
  // Nothing else caps how many rows one account can add. Only a review that would be saved counts.
  if (await tooManyShared("reviews-day", access.account.user_id, 5, 86_400)) return fail(429, "slow_down");
  try {
    const { error } = await asPerson(access.token).from("app_reviews").insert({
      user_id: access.account.user_id,
      rating: review.rating,
      comment: review.comment || null,
      can_feature: review.canFeature,
      app_day: review.appDay ?? null,
    });
    if (error) throw error;
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logFailure("Could not save a review", error);
    return fail(503, "try_again");
  }
}
