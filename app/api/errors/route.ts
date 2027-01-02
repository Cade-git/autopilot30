import { signalsOptOut } from "@/lib/insights/flag";
import { readReport } from "@/lib/insights/clean";
import { errorsOn, sendToSentry } from "@/lib/server/sentry";
import { fail, limited, overLimit, readFields } from "@/lib/server/request";

export const runtime = "nodejs";

/** Takes a fault from the browser, cleans it again and passes it on. Asks for no account and keeps nothing. */
export async function POST(req: Request) {
  const done = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  if (!errorsOn() || signalsOptOut(req.headers)) return done;
  if (limited(req, "errors", 10) || overLimit("errors|everyone", 120)) return fail(429, "slow_down");
  const body = await readFields(req, 8_000);
  if (body instanceof Response) return body;
  const report = readReport(body);
  if (!report) return fail(400, "bad_request");
  await sendToSentry(report);
  return done;
}
