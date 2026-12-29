import { NextResponse } from "next/server";
import { keysMatch } from "@/lib/server/gates";
import { deleteOldUploads } from "@/lib/server/recipeAi/storage";
import { fail } from "@/lib/server/request";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Imports delete their own video. This removes what an interrupted one left behind. The job runs once a day, so the
 * age limit is 30 minutes (an import takes two at most), not 24 hours: a leftover is then gone within about a day,
 * where a 24-hour limit could keep it for almost two.
 */
const MAX_AGE_MS = 30 * 60 * 1000;

async function run(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || !keysMatch(req.headers.get("authorization"), `Bearer ${secret}`)) return fail(401, "unauthorized");
  try {
    return NextResponse.json({ ok: true, deleted: await deleteOldUploads(MAX_AGE_MS) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "The recipe upload clean-up failed");
    return fail(503, "try_again");
  }
}

export const GET = run;
export const POST = run;
