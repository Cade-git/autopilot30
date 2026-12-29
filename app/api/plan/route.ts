import { NextResponse } from "next/server";
import { calcTargets, isHealthyPlan } from "@/lib/calc";
import { MEALS } from "@/lib/data/meals";
import { normalizeCustomRecipes } from "@/lib/logic/customRecipes";
import { normalizeFavoriteMealIds } from "@/lib/logic/favorites";
import { isFoodPrefList, normalizeFoodPrefList } from "@/lib/logic/foodPrefs";
import { generatePlan, mealsForPlan, setCustomMeals } from "@/lib/plan";
import { readPlanInput } from "@/lib/planRequest";
import { raiseProtein } from "@/lib/protein";
import { checkAccess } from "@/lib/server/access";
import { consentDenied } from "@/lib/server/consent";
import { fail, fromOurSite, flooded, readBody, tooFast } from "@/lib/server/request";
import { db } from "@/lib/server/supabase";

/** New plans one account can make each month. Far more than one person needs. */
const MAX_PLANS = 30;

/** Optional hearted meals. Missing means none; anything malformed is rejected. */
function readFavoriteMealIds(v: unknown): string[] | null {
  if (typeof v !== "object" || v === null) return [];
  const ids = (v as { favoriteMealIds?: unknown }).favoriteMealIds;
  if (ids === undefined) return [];
  if (!Array.isArray(ids) || ids.length > MEALS.length) return null;
  const normalized = normalizeFavoriteMealIds(ids);
  return normalized.length === ids.length ? normalized : null;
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
  const access = await checkAccess();
  if (access === "unreachable") return fail(503, "try_again");
  const { account, paid } = access;
  if (!account || !paid) return fail(402, "not_paid");
  const denied = await consentDenied(account.user_id);
  if (denied) return denied;
  if (flooded(req, "plan", 10)) return fail(429, "slow_down");

  const body = await readBody(req, 80_000);
  if (body === null) return fail(413, "too_large");
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return fail(400, "bad_request");
  }
  const input = readPlanInput(json);
  if (!input) return fail(400, "bad_request");
  const favoriteMealIds = readFavoriteMealIds(json);
  if (!favoriteMealIds) return fail(400, "bad_request");
  const foodDislikes = readFoodPrefs(json, "foodDislikes");
  const foodLikes = readFoodPrefs(json, "foodLikes");
  if (!foodDislikes || !foodLikes) return fail(400, "bad_request");
  const customRecipes = normalizeCustomRecipes((json as { customRecipes?: unknown }).customRecipes);
  if (!isHealthyPlan(input)) return fail(422, "below_healthy_weight");

  if (tooFast("plan", account.user_id, 10)) return fail(429, "slow_down");
  setCustomMeals(customRecipes);
  const meals = generatePlan(input, mealsForPlan(customRecipes), favoriteMealIds, { favoriteMealIds, foodDislikes, foodLikes });
  // Checked first, so a list of dislikes that leaves nothing does not use up one of the month's plans.
  if (!meals.length) return fail(422, "needs_likes");
  try {
    if (!(await db<boolean>("count_plan", { p_user: account.user_id, p_month: new Date().toISOString().slice(0, 7), p_max: MAX_PLANS }))) return fail(403, "plan_limit");
  } catch {
    return fail(503, "try_again");
  }
  const targets = calcTargets(input);
  setCustomMeals(customRecipes); // another request may have run in between
  return NextResponse.json(
    { targets, plan: raiseProtein(meals, input, targets, favoriteMealIds, foodDislikes, foodLikes, customRecipes) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
