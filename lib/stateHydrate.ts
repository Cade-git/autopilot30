import { cycleStartDateOf, normalizeCycleNumber } from "./cycle";
import { isDateKey } from "./dates";
import { isTaste } from "./logic/taste";
import { isLinked } from "./household";
import { normalizeCustomRecipes } from "./logic/customRecipes";
import { normalizeFavoriteMealIds } from "./logic/favorites";
import { normalizeFoodPrefList } from "./logic/foodPrefs";
import { normalizeWaterAdds, normalizeWaterUnit, ozToBottles, waterOzFromLog } from "./logic/water";
import { normalizeWorkoutLogs, normalizeWorkoutMode } from "./logic/workouts";
import { isRecipePlanMode } from "./logic/recipePlan";
import { reviewPromptFieldsOf } from "./review/prompt";
import { setCustomMeals } from "./plan";
import { emptyState } from "./state";
import type { AppState, DailyLog } from "./types";

function hydrateLog(log: DailyLog): DailyLog {
  const bottles = typeof log.water === "number" ? log.water : undefined;
  const staleOz = typeof log.waterOz === "number" && bottles !== undefined && bottles >= 0 && bottles <= 4 && ozToBottles(log.waterOz) !== bottles;
  const waterOz = staleOz ? bottles * 16 : waterOzFromLog(log);
  return {
    ...log,
    waterOz: waterOz || undefined,
    water: waterOz ? ozToBottles(waterOz) : log.water,
    waterAdds: log.waterAdds ? normalizeWaterAdds(log.waterAdds) : undefined,
  };
}

const unsentIds = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((id): id is string => typeof id === "string" && id.length > 0 && id.length <= 120))].slice(0, 200) : []);

/** Fill fields added after a save so older local copies keep working. */
export function hydrateState(state: AppState): AppState {
  const merged = { ...emptyState(), ...state };
  const logs = Object.fromEntries(Object.entries(merged.logs ?? {}).map(([date, log]) => [date, hydrateLog(log)]));
  const next = {
    ...merged,
    logs,
    taste: isTaste(merged.taste) ? merged.taste : undefined,
    linked: isLinked(merged.linked) ? merged.linked : undefined,
    favoriteMealIds: normalizeFavoriteMealIds(merged.favoriteMealIds),
    foodDislikes: normalizeFoodPrefList(merged.foodDislikes),
    foodLikes: normalizeFoodPrefList(merged.foodLikes),
    customRecipes: normalizeCustomRecipes(merged.customRecipes),
    recipePlanMode: isRecipePlanMode(merged.recipePlanMode) ? merged.recipePlanMode : null,
    pastRecipes: normalizeCustomRecipes(merged.pastRecipes),
    recipePlanUnsent: merged.recipePlanUnsent === true,
    recipesUnsent: unsentIds(merged.recipesUnsent),
    recipeDeletesUnsent: unsentIds(merged.recipeDeletesUnsent),
    recipesChanged: merged.recipesChanged === true,
    cycleNumber: normalizeCycleNumber(merged.cycleNumber),
    cycleStartDate: isDateKey(merged.cycleStartDate) ? merged.cycleStartDate : cycleStartDateOf(merged),
    waterTargetOz: merged.waterTargetOz == null ? null : merged.waterTargetOz,
    waterUnit: normalizeWaterUnit(merged.waterUnit),
    workoutMode: normalizeWorkoutMode(merged.workoutMode),
    workoutLogs: normalizeWorkoutLogs(merged.workoutLogs),
    ...reviewPromptFieldsOf(merged),
    settings: { ...emptyState().settings, ...merged.settings },
  };
  setCustomMeals(next.customRecipes, next.pastRecipes);
  return next;
}
