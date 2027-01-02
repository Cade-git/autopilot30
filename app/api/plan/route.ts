import { NextResponse } from "next/server";
import { calcTargets, isHealthyPlan } from "@/lib/calc";
import { composePlan } from "@/lib/composePlan";
import { fromSavedDiet } from "@/lib/eatingStyle";
import { withPorkDisliked } from "@/lib/legacyState";
import { loadLibrary } from "@/lib/server/library";
import { normalizeCustomRecipes } from "@/lib/logic/customRecipes";
import { normalizeFavoriteMealIds } from "@/lib/logic/favorites";
import { isFoodPrefList, normalizeFoodPrefList } from "@/lib/logic/foodPrefs";
import { isTaste } from "@/lib/logic/taste";
import { readRecipePlan } from "@/lib/logic/recipePlan";
import { readPlanInput } from "@/lib/planRequest";
import { checkAccess } from "@/lib/server/access";
import { consentDenied, readConsent } from "@/lib/server/consent";
import { tooManyShared } from "@/lib/server/account";
import { fail, flooded, fromOurSite, logFailure, readBody, tooFast } from "@/lib/server/request";
import { db } from "@/lib/server/supabase";

/** New plans one account can make each month. Far more than one person needs. */
const MAX_PLANS = 30;

/** Room for 40 saved recipes, each with up to 40 ingredients. The app leaves out their steps. */
const MAX_BODY = 300_000;

/** Optional hearted meals. Missing means none; anything malformed is rejected. */
function readFavoriteMealIds(v: unknown): string[] | null {
  if (typeof v !== "object" || v === null) return [];
  const ids = (v as { favoriteMealIds?: unknown }).favoriteMealIds;
  if (ids === undefined) return [];
  if (!Array.isArray(ids) || ids.length > 1000 || !ids.every((id) => typeof id === "string" && id.length <= 80)) return null;
  // A heart on a meal this server hasn't read yet is left out rather than failing the plan.
  return normalizeFavoriteMealIds(ids);
}

function readFoodPrefs(json: unknown, key: "foodDislikes" | "foodLikes"): string[] | null {
  if (typeof json !== "object" || json === null) return [];
  const ids = (json as Record<string, unknown>)[key];
  if (ids === undefined) return [];
  if (!isFoodPrefList(ids)) return null;
  return normalizeFoodPrefList(ids);
}

/** Personal plans are built here for signed-in accounts. With the paywall on, that also needs a subscription. The app then saves them (app/api/sync). */
export async function POST(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  const access = await checkAccess(readConsent);
  if (access === "unreachable") return fail(503, "try_again");
  const { account, paid } = access;
  if (!account || !paid) return fail(402, "not_paid");
  const [denied] = await Promise.all([consentDenied(account.user_id), loadLibrary()]);
  if (denied) return denied;
  if (flooded(req, "plan", 10)) return fail(429, "slow_down");

  const body = await readBody(req, MAX_BODY);
  if (body === null) return fail(413, "too_large");
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return fail(400, "bad_request");
  }
  // An app from before the meal library can't show its meals. It asks again after it has updated.
  if (typeof (json as { library?: unknown } | null)?.library !== "string") return fail(409, "update_app");
  const input = readPlanInput(json);
  if (!input) return fail(400, "bad_request");
  const favoriteMealIds = readFavoriteMealIds(json);
  if (!favoriteMealIds) return fail(400, "bad_request");
  const listed = readFoodPrefs(json, "foodDislikes");
  const foodDislikes = listed && fromSavedDiet((json as { dietPreference?: unknown }).dietPreference).dislikesPork ? withPorkDisliked(listed) : listed;
  const foodLikes = readFoodPrefs(json, "foodLikes");
  if (!foodDislikes || !foodLikes) return fail(400, "bad_request");
  const customRecipes = normalizeCustomRecipes((json as { customRecipes?: unknown }).customRecipes);
  // What they liked only changes the order of things, so anything malformed is left out.
  const { taste, away } = json as { taste?: unknown; away?: unknown };
  if (!isHealthyPlan(input)) return fail(422, "below_healthy_weight");

  if (tooFast("plan", account.user_id, 10) || (await tooManyShared("plan", account.user_id, 10))) return fail(429, "slow_down");
  const targets = calcTargets(input);
  const { plan } = composePlan(input, targets, { favoriteMealIds, foodDislikes, foodLikes, customRecipes, taste: isTaste(taste) ? taste : undefined, away: Array.isArray(away) ? away.filter((id) => typeof id === "string").slice(0, 200) : undefined, recipePlan: readRecipePlan((json as { recipePlan?: unknown }).recipePlan) });
  // Checked first, so a list of dislikes that leaves nothing does not use up one of the month's plans.
  if (!plan.length) return fail(422, "needs_likes");
  try {
    if (!(await db<boolean>("count_plan", { p_user: account.user_id, p_month: new Date().toISOString().slice(0, 7), p_max: MAX_PLANS }))) return fail(403, "plan_limit");
  } catch (error) {
    logFailure("Could not count a plan", error);
    return fail(503, "try_again");
  }
  return NextResponse.json(
    { targets, plan },
    { headers: { "Cache-Control": "no-store" } },
  );
}
