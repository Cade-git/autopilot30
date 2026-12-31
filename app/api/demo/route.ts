import { NextResponse } from "next/server";
import { isDateKey } from "@/lib/dates";
import { createDemoState, createStalledDemoState } from "@/lib/demoSeed";
import { loadLibrary } from "@/lib/server/library";
import { fail, limited } from "@/lib/server/request";

/** The sample user everyone can try. Takes only a date, so it cannot build a real plan. */
export async function GET(req: Request) {
  if (limited(req, "demo", 60)) return fail(429, "slow_down");
  const params = new URL(req.url).searchParams;
  const today = params.get("today");
  if (!isDateKey(today)) return fail(400, "bad_request");
  await loadLibrary();
  const state = params.get("day") === "16" ? createStalledDemoState(today) : createDemoState(today);
  return NextResponse.json(state, { headers: { "Cache-Control": "no-store" } });
}
