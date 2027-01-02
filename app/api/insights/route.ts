import { NextResponse } from "next/server";
import { insightsEnabled, signalsOptOut } from "@/lib/insights/flag";
import { STEPS } from "@/lib/insights/funnel";
import { INSIGHTS_NOTICE, INSIGHTS_NOTICE_VERSION } from "@/lib/insights/notice";
import { currentSession } from "@/lib/server/account";
import { fail, limited, overLimit, readFields } from "@/lib/server/request";
import { db } from "@/lib/server/supabase";

export const runtime = "nodejs";
const json = (on: boolean) => NextResponse.json({ on }, { headers: { "Cache-Control": "no-store", Vary: "Sec-GPC" } });
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

/** Whether this browser may be counted at all. Global Privacy Control is read here, from the request itself. */
export function GET(req: Request) {
  return json(insightsEnabled() && !signalsOptOut(req.headers));
}

/** Stores a choice, or steps for somebody who said yes. Both go when the account is deleted. */
export async function POST(req: Request) {
  if (!insightsEnabled()) return json(false);
  if (limited(req, "insights", 30) || overLimit("insights|everyone", 1_200)) return fail(429, "slow_down");
  const body = await readFields(req, 1_000);
  if (body instanceof Response) return body;
  const { visitor } = body;
  if (typeof visitor !== "string" || !UUID.test(visitor)) return fail(400, "bad_request");
  const session = await currentSession();
  if (session === "unreachable") return fail(503, "try_again");
  const user = session?.account.user_id ?? null;
  const signal = signalsOptOut(req.headers);
  try {
    if (body.action === "choose") {
      if (typeof body.on !== "boolean" || body.version !== INSIGHTS_NOTICE_VERSION) return fail(400, "bad_request");
      const on = body.on && !signal;
      await db("usage_choose", { p_visitor: visitor, p_user: user, p_allowed: on, p_version: INSIGHTS_NOTICE_VERSION, p_text: INSIGHTS_NOTICE.text });
      return json(on);
    }
    if (body.action !== "steps" || !Array.isArray(body.steps) || body.steps.length > STEPS.length) return fail(400, "bad_request");
    if (signal) return json(false);
    const asked = body.steps as unknown[];
    return json(await db<boolean>("usage_steps", { p_visitor: visitor, p_user: user, p_steps: STEPS.filter((s) => asked.includes(s)), p_version: INSIGHTS_NOTICE_VERSION }));
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not store a step");
    return fail(503, "try_again");
  }
}
