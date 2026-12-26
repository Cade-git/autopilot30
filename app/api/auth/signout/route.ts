import { NextResponse } from "next/server";
import { endSession } from "@/lib/server/account";
import { readFields } from "@/lib/server/request";

export async function POST(req: Request) {
  const body = await readFields(req, 100);
  if (body instanceof Response) return body;
  await endSession();
  return NextResponse.json({ ok: true });
}
