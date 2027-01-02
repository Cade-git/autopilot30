import { NextResponse } from "next/server";
import { loadLibrary } from "@/lib/server/library";

/**
 * The meals and fast food orders every person sees. The same for everybody and nothing personal, so it may be cached
 * close to them. `?v=` is the version a phone already has: then the answer is empty.
 */
export async function GET(req: Request) {
  const library = await loadLibrary();
  const headers = { "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=86400" };
  if (new URL(req.url).searchParams.get("v") === library.version) return new NextResponse(null, { status: 204, headers });
  return NextResponse.json(library, { headers });
}
