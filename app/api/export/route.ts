import { buildExport, exportFile } from "@/lib/logic/exportData";
import { checkAccess } from "@/lib/server/access";
import { fail, fromOurSite, limited, overLimit } from "@/lib/server/request";
import { asPerson } from "@/lib/server/supabase";
import { emptyState } from "@/lib/state";
import { fromEntries } from "@/lib/sync";
import type { Entries } from "@/lib/sync";

/** Everything the database holds about the signed-in person, as a file. Works without a subscription too: it is their data. */
export async function GET(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  if (limited(req, "export", 20)) return fail(429, "slow_down");
  const format = new URL(req.url).searchParams.get("format") === "csv" ? "csv" : "json";
  const access = await checkAccess();
  if (access === "unreachable") return fail(503, "try_again");
  const { account, token } = access;
  if (!account || !token) return fail(401, "signed_out");
  if (overLimit(`export|${account.user_id}`, 10)) return fail(429, "slow_down");
  try {
    // Read as the person, so the database itself hands out nobody else's rows.
    const db = asPerson(token);
    let { data, error } = await db.rpc("sync_my_data_v2", { p_since: 0, p_changes: {}, p_times: {} });
    if (error?.code === "PGRST202") ({ data, error } = await db.rpc("sync_my_data", { p_since: 0, p_changes: {} }));
    if (error) throw new Error(`Export failed: ${error.message}`);
    if (!data) return fail(401, "signed_out");
    const { data: sentBy } = await db.from("signup_attributions").select("ref_code").maybeSingle();
    const { data: milestones } = await db.from("funnel_events").select("event, day");
    const state = fromEntries((data as { entries: Entries }).entries, emptyState());
    const file = exportFile(buildExport(state, "Your account, saved in the cloud", new Date().toISOString(), account.email, sentBy?.ref_code, milestones ?? []), format);
    return new Response(file.text, {
      headers: { "Content-Type": file.type, "Content-Disposition": `attachment; filename="${file.name}"`, "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Export failed");
    return fail(503, "try_again");
  }
}
