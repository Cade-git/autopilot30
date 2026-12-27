import { APP_NAME } from "../config";
import { getFastFood } from "../data/fastFood";
import { MEALS } from "../data/meals";
import { WATER_TARGET } from "../dayExtras";
import type { AppState, PlannedMeal } from "../types";
import { kgToLb } from "../units";

const lb = (kg: number) => Math.round(kgToLb(kg) * 10) / 10;

/** Everything saved for one person, written so they can read it. `source` says where it came from. */
export function buildExport(state: AppState, source: string, exportedAt: string, email: string | null = null, referredBy: string | null = null, milestones: { event: string; day: string }[] = []) {
  // Looked up here rather than with getMeal: on the server that would share recipes between requests.
  const names = new Map([...MEALS.map((m) => [m.id, m.name] as const), ...state.customRecipes.map((r) => [r.id, r.title] as const)]);
  const nameOf = (m: PlannedMeal) => {
    const order = m.fastFoodOrderId ? getFastFood(m.fastFoodOrderId) : undefined;
    return order ? `${order.chain}: ${order.order}` : names.get(m.mealId) ?? "Deleted recipe";
  };
  const { profile, targets } = state;
  const plan = new Map(state.plan.map((d) => [d.date, d]));
  const dates = [...new Set([...plan.keys(), ...Object.keys(state.logs)])].sort();
  return {
    app: APP_NAME,
    source,
    exportedAt,
    email,
    referredBy,
    milestones,
    profile: profile && {
      sex: profile.sex, age: profile.age, heightCm: Math.round(profile.heightCm * 10) / 10,
      startWeightLb: lb(profile.startWeightKg), goalWeightLb: lb(profile.goalWeightKg),
      activity: profile.activityLevel, diet: profile.dietPreference, mealsPerDay: profile.mealsPerDay,
      pace: profile.pace ?? "steady", units: profile.units, startDate: profile.startDate,
    },
    targets: targets && { calories: targets.calorieTarget, proteinG: targets.proteinFloorG, steps: targets.stepTarget, waterBottles: WATER_TARGET },
    days: dates.map((date) => {
      const day = plan.get(date);
      const log = state.logs[date];
      return {
        date,
        day: day?.dayNumber ?? null,
        meals: (day?.meals ?? []).map((m) => ({ slot: m.slot, name: log?.extraFoods?.some((f) => f.offPlan?.slot === m.slot) ? "Ate out" : nameOf(m), eaten: m.eaten, swapped: m.mealId !== m.originalMealId || !!m.fastFoodOrderId })),
        steps: log?.steps ?? null,
        stepGoalMet: log?.stepsDone ?? false,
        weightLb: log?.weightKg === undefined ? null : lb(log.weightKg),
        waterBottles: log?.water ?? 0,
        bonusWorkout: log?.workout ?? false,
        extraFoods: (log?.extraFoods ?? []).map((f) => ({ name: f.name, calories: Math.round(f.calories), proteinG: Math.round(f.proteinG) })),
      };
    }),
    checkIns: state.adjustments.map(({ startsOn, approved, calorieTarget, stepTarget }) => ({ startsOn, approved, calories: calorieTarget, steps: stepTarget })),
    approvedPlanChanges: state.adjustments.filter((a) => a.approved).map(({ startsOn, calorieTarget, stepTarget }) => ({ startsOn, calories: calorieTarget, steps: stepTarget })),
    favoriteMeals: state.favoriteMealIds.map((id) => names.get(id) ?? id),
    foodLikes: state.foodLikes,
    foodDislikes: state.foodDislikes,
    customRecipes: state.customRecipes,
    checkedGroceries: Object.entries(state.groceryChecks).filter(([, v]) => v).map(([k]) => {
      const [week, item] = [k.slice(0, k.indexOf(":")), k.slice(k.indexOf(":") + 1)];
      return { week: Number(week) + 1, item: item.split("|")[0] };
    }),
    reminders: state.settings.reminders ?? null,
  };
}

export type ExportedData = ReturnType<typeof buildExport>;

/** Text that starts like a formula would run when the file is opened in a spreadsheet, so it gets a quote in front. */
const cell = (v: string | number | boolean | null): string => {
  if (typeof v !== "string") return v === null ? "" : typeof v === "boolean" ? (v ? "yes" : "no") : String(v);
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** One row for each day. The JSON file also has the recipes and settings. */
export function exportCsv(data: ExportedData): string {
  const slots = ["breakfast", "lunch", "dinner", "snack"] as const;
  const head = ["Date", "Day", ...slots.flatMap((s) => [s[0].toUpperCase() + s.slice(1), `${s[0].toUpperCase()}${s.slice(1)} eaten`]), "Steps", "Step goal met", "Weight (lb)", "Water (bottles)", "Bonus workout", "Extra foods"];
  const rows = data.days.map((d) => [
    d.date, d.day,
    ...slots.flatMap((s) => { const m = d.meals.find((x) => x.slot === s); return [m?.name ?? null, m ? m.eaten : null]; }),
    d.steps, d.stepGoalMet, d.weightLb, d.waterBottles, d.bonusWorkout, d.extraFoods.map((f) => `${f.name} (${f.calories} kcal)`).join("; "),
  ]);
  // The mark at the start makes Excel read accents correctly.
  return `\uFEFF${[head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
}

export const exportFile = (data: ExportedData, format: "json" | "csv") => ({
  name: `easylean-data-${data.exportedAt.slice(0, 10)}.${format}`,
  type: format === "csv" ? "text/csv; charset=utf-8" : "application/json; charset=utf-8",
  text: format === "csv" ? exportCsv(data) : `${JSON.stringify(data, null, 2)}\n`,
});
