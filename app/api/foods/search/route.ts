import { NextResponse } from "next/server";
import { searchFoods } from "@/lib/foods/search";
import { fail, limited, logFailure } from "@/lib/server/request";

const CACHE = "public, s-maxage=86400, stale-while-revalidate=604800";

/** Food database search for the Meals screen. Cached in memory; USDA key is optional. */
export async function GET(req: Request) {
  if (limited(req, "foods", 60)) return fail(429, "slow_down");
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2 || q.length > 80) return fail(400, "bad_request");
  try {
    const foods = await searchFoods(q);
    return NextResponse.json({ foods }, { headers: { "Cache-Control": CACHE } });
  } catch (error) {
    logFailure("Food search failed", error);
    return fail(503, "try_again");
  }
}
