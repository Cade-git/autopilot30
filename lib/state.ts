import { STORAGE_VERSION } from "./config";
import type { AppState } from "./types";

export function emptyState(): AppState {
  return {
    version: STORAGE_VERSION,
    access: "none",
    profile: null,
    targets: null,
    plan: [],
    logs: {},
    groceryChecks: {},
    settings: { installBannerDismissed: false, demoPillDismissed: false },
  };
}
