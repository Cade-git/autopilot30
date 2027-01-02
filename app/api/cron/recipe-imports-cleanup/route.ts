import { NextResponse } from "next/server";
import { keysMatch } from "@/lib/server/gates";
import { deleteOldUploads } from "@/lib/server/recipeAi/storage";
import { fail } from "@/lib/server/request";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Video import is gone, but this job stays: it is the only thing that deletes a video an interrupted import left
 * behind, also for people who deleted their account. The storage policy in migration 094 still lets a signed-in
 * person add a file to their own folder. Remove this job, its entry in vercel.json, and lib/server/recipeAi/storage.ts
 * together, once that policy is dropped and the bucket is empty.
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
