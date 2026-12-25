import type { StorageAdapter } from "./StorageAdapter";

/**
 * Placeholder for Supabase persistence. Supabase calls are async and this interface is
 * synchronous, so the simplest upgrade is to keep localStorage as the instant cache and
 * push/pull AppState to a per-user row in the background.
 */
const notImplemented = (): never => {
  throw new Error("supabaseAdapter: not implemented");
};

export const supabaseAdapter: StorageAdapter = {
  load: notImplemented,
  save: notImplemented,
  clear: notImplemented,
  setAside: notImplemented,
  takeBack: notImplemented,
};
