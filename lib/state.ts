import { STORAGE_VERSION } from "./config";
import { DEFAULT_NOTIFICATIONS } from "./logic/notifications";
import { emptyPersonal } from "./logic/personal";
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
    foodDislikes: [],
    foodLikes: [],
    customRecipes: [],
    personal: emptyPersonal(),
    cycleNumber: 1,
    cycleStartDate: "",
    waterTargetOz: null,
    waterUnit: "oz",
    workoutMode: "home",
    workoutLogs: [],
    reviewPromptShownAt: null,
    reviewPromptDismissCount: 0,
    reviewPromptLastDismissedAt: null,
    reviewSubmittedAt: null,
    settings: { installBannerDismissed: false, demoPillDismissed: false, notifications: { ...DEFAULT_NOTIFICATIONS } },
  };
}
