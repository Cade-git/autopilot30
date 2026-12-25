import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ACCESS_COOKIE, ACCESS_MAX_AGE, cookieOptions, restore, restoreCodeFor } from "@/lib/server/access";
import { fail, fromOurSite, limited, readBody } from "@/lib/server/request";
import { readRestoreCode } from "@/lib/server/restoreCode";

/** Opens an earlier purchase on this device. */
export async function POST(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  const jar = await cookies();
  if (limited(req, "restore", 10)) return fail(429, "slow_down");

  const body = await readBody(req, 500);
  if (body === null) return fail(413, "too_large");
  let code: string | null = null;
  try {
    code = readRestoreCode((JSON.parse(body) as { code?: unknown } | null)?.code);
  } catch {
    // Handled below, like any other unusable code.
  }
  if (!code) return fail(400, "bad_code");

  // Typing your own code again on the same device should not use up a restore.
  if ((await restoreCodeFor(jar.get(ACCESS_COOKIE)?.value)) === code) return NextResponse.json({ ok: true });

  const result = await restore(code);
  if (result === "unknown") return fail(404, "unknown_code");
  if (result === "full") return fail(403, "device_limit");
  if (result === "retry") return fail(503, "try_again");
  jar.set(ACCESS_COOKIE, result.token, cookieOptions(ACCESS_MAX_AGE));
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
