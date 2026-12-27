import { CLIENT_EVENTS } from "@/lib/funnel";
import { currentAccount } from "@/lib/server/account";
import { logFunnel } from "@/lib/server/attribution";
import { accountsReady } from "@/lib/server/env";
import { fail, limited, overLimit, readFields } from "@/lib/server/request";

const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

/** One step of the beta funnel ({ event, timezone }). Who it was and who sent them are read from the cookies, never from the body. */
export async function POST(req: Request) {
  if (limited(req, "events", 30)) return fail(429, "slow_down");
  const body = await readFields(req, 300);
  if (body instanceof Response) return body;
  const event = CLIENT_EVENTS.find((e) => e === body.event);
  if (!event) return fail(400, "bad_request");
  // Visitors without an account can't be told apart, so a flood from many addresses stops here.
  if (overLimit("events|all", 3_000)) return fail(429, "slow_down");
  if (!accountsReady()) return done();
  const account = await currentAccount();
  if (account === "unreachable") return done();
  await logFunnel(event, account?.user_id ?? null, typeof body.timezone === "string" ? body.timezone.slice(0, 64) : "UTC");
  return done();
}
