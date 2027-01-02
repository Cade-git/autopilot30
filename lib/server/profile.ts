import { asPerson } from "./supabase";

interface SyncCore {
  profile?: unknown;
  targets?: unknown;
}

/** True when this account already saved a quiz plan in Supabase. Empty signup rows do not count. */
export async function accountHasCompletedPlan(token: string | null): Promise<boolean> {
  if (!token) return false;
  try {
    const { data, error } = await asPerson(token).rpc("sync_my_data", { p_since: 0, p_changes: {} });
    if (error || !data) return false;
    const core = (data as { entries?: { core?: SyncCore } }).entries?.core;
    return !!core?.profile && !!core?.targets;
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Could not read the saved plan");
    return false;
  }
}
