import { NextResponse } from "next/server";
import { recipeAiLimits, videoMaxMb } from "@/lib/server/recipeAiConfig";
import { importGate, readAccess } from "@/lib/server/recipeAi/gate";
import { capMessage, placesLeft, refuse } from "@/lib/server/recipeAi/quota";
import { newUpload, VIDEO_TYPES } from "@/lib/server/recipeAi/storage";
import { fail, fromOurSite, readFields } from "@/lib/server/request";

export const runtime = "nodejs";

/** A one-time address so the browser can send a video straight to our private storage. */
export async function POST(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  const gate = await importGate(await readAccess(), "video", "upload");
  if (gate instanceof Response) return gate;
  const body = await readFields(req, 2_000);
  if (body instanceof Response) return body;
  const { mimeType, size } = body;
  if (typeof mimeType !== "string" || !Object.hasOwn(VIDEO_TYPES, mimeType)) {
    return refuse(400, "bad_type", "Use an MP4, MOV, or WebM video.");
  }
  if (typeof size !== "number" || !(size > 0)) return fail(400, "bad_request");
  if (size > videoMaxMb() * 1024 * 1024) return refuse(413, "too_large", `That video is over ${videoMaxMb()} MB. Try a shorter one.`);
  try {
    // Said before the upload, so nobody sends 100 MB for nothing. The place itself is taken when the video is read.
    if ((await placesLeft(gate.account.user_id)).video < 1) {
      return refuse(429, "daily_limit", capMessage("video", "user", recipeAiLimits("video").perUser));
    }
    return NextResponse.json(await newUpload(gate.account.user_id, mimeType), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not make an upload address");
    return fail(503, "try_again");
  }
}
