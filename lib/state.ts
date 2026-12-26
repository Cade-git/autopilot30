import { STORAGE_VERSION } from "./config";
import type { AppState } from "./types";

export function emptyState(): AppState {
  return {
    version: STORAGE_VERSION,
    access: "none",
    planId: "",
    profile: null,
    targets: null,
    plan: [],
    logs: {},
    groceryChecks: {},
    adjustments: [],
    favoriteMealIds: [],
    settings: { installBannerDismissed: false, demoPillDismissed: false },
  };
}
