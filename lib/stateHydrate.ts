import { normalizeFavoriteMealIds } from "./logic/favorites";
import { normalizeFoodPrefList } from "./logic/foodPrefs";
import { normalizeNotifications } from "./logic/notifications";
import { emptyState } from "./state";
import type { AppState } from "./types";

/** Fill fields added after a save so older local copies keep working. */
export function hydrateState(state: AppState): AppState {
  const merged = { ...emptyState(), ...state };
  return {
    ...merged,
    favoriteMealIds: normalizeFavoriteMealIds(merged.favoriteMealIds),
    foodDislikes: normalizeFoodPrefList(merged.foodDislikes),
    foodLikes: normalizeFoodPrefList(merged.foodLikes),
    settings: {
      ...emptyState().settings,
      ...merged.settings,
      notifications: normalizeNotifications(merged.settings?.notifications),
    },
  };
}
