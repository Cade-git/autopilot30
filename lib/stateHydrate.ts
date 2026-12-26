import { cycleStartDateOf, normalizeCycleNumber } from "./cycle";
import { isDateKey } from "./dates";
import { normalizeCustomRecipes } from "./logic/customRecipes";
import { normalizeFavoriteMealIds } from "./logic/favorites";
import { normalizeFoodPrefList } from "./logic/foodPrefs";
import { normalizeNotifications } from "./logic/notifications";
import { setCustomMeals } from "./plan";
import { emptyState } from "./state";
import type { AppState } from "./types";

/** Fill fields added after a save so older local copies keep working. */
export function hydrateState(state: AppState): AppState {
  const merged = { ...emptyState(), ...state };
  const next = {
    ...merged,
    favoriteMealIds: normalizeFavoriteMealIds(merged.favoriteMealIds),
    foodDislikes: normalizeFoodPrefList(merged.foodDislikes),
    foodLikes: normalizeFoodPrefList(merged.foodLikes),
    customRecipes: normalizeCustomRecipes(merged.customRecipes),
    cycleNumber: normalizeCycleNumber(merged.cycleNumber),
    cycleStartDate: isDateKey(merged.cycleStartDate) ? merged.cycleStartDate : cycleStartDateOf(merged),
    settings: {
      ...emptyState().settings,
      ...merged.settings,
      notifications: normalizeNotifications(merged.settings?.notifications),
    },
  };
  setCustomMeals(next.customRecipes);
  return next;
}
