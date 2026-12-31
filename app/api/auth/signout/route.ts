import { NextResponse } from "next/server";
import { currentSession, endSession } from "@/lib/server/account";
import { readFields } from "@/lib/server/request";
import { asPerson } from "@/lib/server/supabase";

export async function POST(req: Request) {
  const body = await readFields(req, 2_000);
  if (body instanceof Response) return body;
  // The device being signed out of stops getting this person's reminders, which name their meals. Here, and not
  // in a request of its own, so it can never happen without the sign-out or the other way round. Only ever the one
  // device that is named, and only the person's own row: their other phones keep their reminders.
  const endpoint = typeof body.endpoint === "string" && body.endpoint.length <= 1_500 ? body.endpoint : "";
  if (endpoint) {
    try {
      const session = await currentSession();
      if (session && session !== "unreachable") {
        await asPerson(session.token).from("push_subscriptions").delete().eq("user_id", session.account.user_id).eq("endpoint", endpoint);
      }
    } catch (error) {
      // Signing out comes first. The browser still drops its side, so nothing can arrive here.
      console.error(error instanceof Error ? error.message : "A device's reminders could not be removed at sign-out");
    }
  }
  await endSession();
  return NextResponse.json({ ok: true });
}
