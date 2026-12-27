import { NextResponse } from "next/server";
import { isCustomRecipe, isCustomRecipeId, normalizeCustomRecipes } from "@/lib/logic/customRecipes";
import { checkAccess } from "@/lib/server/access";
import { recipeFromRow, recipeToRow } from "@/lib/server/recipes";
import { fail, fromOurSite, limited, readFields } from "@/lib/server/request";
import { asPerson } from "@/lib/server/supabase";

export const runtime = "nodejs";

async function person() {
  const access = await checkAccess();
  if (access === "unreachable") return fail(503, "try_again");
  if (!access.account || !access.token) return fail(401, "signed_out");
  return access;
}

export async function GET(req: Request) {
  if (limited(req, "recipes-get", 60)) return fail(429, "slow_down");
  const access = await person();
  if (access instanceof Response) return access;
  try {
    const { data, error } = await asPerson(access.token!).from("custom_recipes").select("*").order("updated_at", { ascending: false });
    if (error) throw error;
    const recipes = normalizeCustomRecipes((data ?? []).map((row) => recipeFromRow(row as Record<string, unknown>)).filter(Boolean));
    return NextResponse.json({ recipes }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ recipes: [] }, { headers: { "Cache-Control": "no-store" } });
  }
}

export async function POST(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  if (limited(req, "recipes", 40)) return fail(429, "slow_down");
  const access = await person();
  if (access instanceof Response) return access;
  if (!access.paid) return fail(402, "not_paid");
  const body = await readFields(req, 40_000);
  if (body instanceof Response) return body;
  const [recipe] = normalizeCustomRecipes([body]);
  if (!recipe || !isCustomRecipe(recipe)) return fail(400, "bad_request");
  try {
    const { error } = await asPerson(access.token!).from("custom_recipes").upsert(recipeToRow(access.account!.user_id, recipe));
    if (error) throw error;
    return NextResponse.json({ ok: true, recipe }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail(503, "try_again");
  }
}

export async function DELETE(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  if (limited(req, "recipes-delete", 40)) return fail(429, "slow_down");
  const access = await person();
  if (access instanceof Response) return access;
  const body = await readFields(req, 400);
  if (body instanceof Response) return body;
  if (!isCustomRecipeId(body.id)) return fail(400, "bad_request");
  try {
    const { error } = await asPerson(access.token!).from("custom_recipes").delete().eq("id", body.id);
    if (error) throw error;
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail(503, "try_again");
  }
}
