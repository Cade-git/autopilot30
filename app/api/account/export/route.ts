import { currentAccount, tooMany } from "@/lib/server/account";
import { consentProof } from "@/lib/server/consent";
import { fail, flooded, fromOurSite } from "@/lib/server/request";
import { asServer, db } from "@/lib/server/supabase";

const PER_HOUR = 5;

/**
 * Everything we store for the signed-in person, as a file. Works without a subscription and without the current
 * terms, because it is their data either way. The database logs each download in data_exports.
 */
export async function POST(req: Request) {
  if (!fromOurSite(req)) return fail(403, "wrong_site");
  if (flooded(req, "export", PER_HOUR)) return fail(429, "slow_down");
  const account = await currentAccount();
  if (account === "unreachable") return fail(503, "try_again");
  if (!account) return fail(401, "signed_out");
  try {
    if (await tooMany("export", account.user_id, PER_HOUR, 3600)) return fail(429, "slow_down");
    const { data, error } = await asServer().auth.admin.getUserById(account.user_id);
    if (error || !data.user) throw new Error(`Could not read the account to export: ${error?.message}`);
    const { user_agent, ip_hash } = consentProof(req);
    const stored = await db<Record<string, unknown[]>>("export_my_data", { p_user: account.user_id, p_user_agent: user_agent, p_ip_hash: ip_hash });
    const exportedAt = new Date().toISOString();
    const file = {
      app: "EasyLean",
      exportedAt,
      account: {
        id: data.user.id,
        email: data.user.email ?? null,
        createdAt: data.user.created_at,
        lastSignInAt: data.user.last_sign_in_at ?? null,
        signInMethods: data.user.app_metadata?.providers ?? [],
        profileDetails: data.user.user_metadata ?? {},
      },
      data: stored,
    };
    console.info("Data export: one account downloaded its data");
    return new Response(JSON.stringify(file, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="easylean-data-${exportedAt.slice(0, 10)}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Export failed");
    return fail(503, "try_again");
  }
}
