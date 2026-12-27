import { NextResponse } from "next/server";
import { findFoods } from "@/lib/foods/search";
import { fail, limited } from "@/lib/server/request";

/** Food database search for the Meals screen. Cached for a day for everybody; the USDA key is optional. */
export async function GET(req: Request) {
  if (limited(req, "foods", 60)) return fail(429, "slow_down");
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2 || q.length > 80) return fail(400, "bad_request");
  try {
    const { foods, complete } = await findFoods(q);
    // An answer from an outage must not stay in the host's cache for a day.
    const cache = complete ? "public, s-maxage=86400, stale-while-revalidate=604800" : "public, s-maxage=60";
    return NextResponse.json({ foods }, { headers: { "Cache-Control": cache } });
  } catch {
    return fail(503, "try_again");
  }
}
