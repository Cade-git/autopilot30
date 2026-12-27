import { NextResponse } from "next/server";
import { endSession } from "@/lib/server/account";
import { fail, limited, readFields } from "@/lib/server/request";

export async function POST(req: Request) {
  if (limited(req, "signout", 30)) return fail(429, "slow_down");
  const body = await readFields(req, 100);
  if (body instanceof Response) return body;
  await endSession();
  return NextResponse.json({ ok: true });
}
