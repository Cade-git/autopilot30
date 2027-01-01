import { NextResponse } from "next/server";
import { isCustomRecipe, isCustomRecipeId, normalizeCustomRecipes } from "@/lib/logic/customRecipes";
import { checkAccess } from "@/lib/server/access";
import { consentDenied, readConsent } from "@/lib/server/consent";
import { recipeFromRow, recipeToRow } from "@/lib/server/recipes";
import { tooManyShared } from "@/lib/server/account";
import { fail, flooded, fromOurSite, logFailure, readFields, tooFast } from "@/lib/server/request";
import { asPerson } from "@/lib/server/supabase";

export const runtime = "nodejs";

async function person() {
  const access = await checkAccess(readConsent);
  if (access === "unreachable") return fail(503, "try_again");
  if (!access.account || !access.token) return fail(401, "signed_out");
  const denied = await consentDenied(access.account.user_id);
  if (denied) return denied;
  return access;
}

export async function GET() {
  const access = await person();
  if (access instanceof Response) return access;
  try {
    const mine = asPerson(access.token!);
    const [{ data, error }, settings] = await Promise.all([
      mine.from("custom_recipes").select("*").order("updated_at", { ascending: false }),
      mine.from("recipe_settings").select("plan_mode").limit(1),
    ]);
    if (error) throw error;
    const recipes = normalizeCustomRecipes((data ?? []).map((row) => recipeFromRow(row as Record<string, unknown>)).filter(Boolean));
    // Left out when it could not be read, so the choice on the device stays.
    const planMode = settings.error ? {} : { planMode: settings.data?.[0]?.plan_mode ?? null };
    return NextResponse.json({ recipes, ...planMode }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logFailure("Could not read recipes", error);
    // Not an empty list: that would say the account has no recipes.
    return fail(503, "try_again");
  }
}

export async function POST(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  if (flooded(req, "recipes", 40)) return fail(429, "slow_down");
  const access = await person();
  if (access instanceof Response) return access;
  const id = access.account!.user_id;
  if (tooFast("recipes", id, 40)) return fail(429, "slow_down");
  // Every save, edit and pin counts for the day too. Far above what cooking takes, and the only cap on rows per account.
  const over = await Promise.all([tooManyShared("recipes", id, 40), tooManyShared("recipes-day", id, 400, 86_400)]);
  if (over.includes(true)) return fail(429, "slow_down");
  if (!access.paid) return fail(402, "not_paid");
  const body = await readFields(req, 40_000);
  if (body instanceof Response) return body;
  const [recipe] = normalizeCustomRecipes([body]);
  if (!recipe || !isCustomRecipe(recipe)) return fail(400, "bad_request");
  try {
    const { error } = await asPerson(access.token!).from("custom_recipes").upsert({ ...recipeToRow(access.account!.user_id, recipe), ...(typeof body.pinned === "boolean" ? { pinned: body.pinned } : {}) });
    if (error) throw error;
    return NextResponse.json({ ok: true, recipe }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logFailure("Could not save a recipe", error);
    return fail(503, "try_again");
  }
}

export async function DELETE(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  if (flooded(req, "recipes-delete", 40)) return fail(429, "slow_down");
  const access = await person();
  if (access instanceof Response) return access;
  if (tooFast("recipes-delete", access.account!.user_id, 40) || (await tooManyShared("recipes-delete", access.account!.user_id, 40))) return fail(429, "slow_down");
  const body = await readFields(req, 400);
  if (body instanceof Response) return body;
  if (!isCustomRecipeId(body.id)) return fail(400, "bad_request");
  try {
    const { error } = await asPerson(access.token!).from("custom_recipes").delete().eq("id", body.id);
    if (error) throw error;
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logFailure("Could not delete a recipe", error);
    return fail(503, "try_again");
  }
}
