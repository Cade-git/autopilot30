import { versionResponse } from "@/lib/server/version";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export function GET() {
  return versionResponse();
}
