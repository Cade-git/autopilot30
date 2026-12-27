import { NextResponse } from "next/server";
import { isBarcode } from "@/lib/foods/normalize";
import { lookupBarcode } from "@/lib/foods/search";
import { fail, limited } from "@/lib/server/request";

/** Open Food Facts' data may be used by anyone who names it. Show this next to the food. */
const attribution = {
  text: "Data from Open Food Facts, available under the Open Database License (ODbL).",
  source: "Open Food Facts",
  url: "https://world.openfoodfacts.org",
  license: "ODbL 1.0",
  licenseUrl: "https://opendatacommons.org/licenses/odbl/1-0/",
};

/** One packaged food by its barcode (8 to 14 digits): { food, attribution }, or 404 when it isn't in the database. */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  if (limited(req, "barcode", 30)) return fail(429, "slow_down");
  const { code } = await params;
  if (!isBarcode(code)) return fail(400, "bad_barcode");
  const { foods, complete } = await lookupBarcode(code.trim());
  if (!complete) return fail(503, "try_again");
  const cache = { "Cache-Control": "public, s-maxage=86400" };
  if (!foods.length) return NextResponse.json({ error: "not_found" }, { status: 404, headers: cache });
  return NextResponse.json({ food: foods[0], attribution }, { headers: cache });
}
