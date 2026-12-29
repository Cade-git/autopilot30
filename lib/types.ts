import type { CustomRecipe } from "./logic/customRecipes";
import type { RecipePlanMode } from "./logic/recipePlan";
import type { LoggedFood } from "./logic/loggedFood";
import type { NotificationPrefs } from "./logic/notifications";
import type { WaterUnit } from "./logic/water";
import type { WorkoutLog, WorkoutMode } from "./logic/workouts";

export type Sex = "female" | "male";
export type UnitSystem = "imperial" | "metric";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "very";
export type DietPreference = "standard" | "no_pork" | "vegetarian" | "microwave_only";
export type Pace = "gentle" | "steady" | "faster";
export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack";
export type Aisle = "meat_deli" | "dairy_eggs" | "produce" | "pantry_frozen";
export type MealTag = "vegetarian" | "microwave_only" | "contains_pork" | "no_cook" | "high_protein";

export interface UserProfile {
  id: string;
  units: UnitSystem; // display only; metric is stored internally
  sex: Sex; // needed for Mifflin-St Jeor
  age: number; // years, 18+
  heightCm: number;
  startWeightKg: number;
  goalWeightKg: number;
  activityLevel: ActivityLevel;
  dietPreference: DietPreference;
  mealsPerDay: 2 | 3; // a snack is always included
  pace?: Pace; // missing on older plans: treated as steady
  dailyStepTarget?: number; // 6,000–12,000 when set; otherwise derived from activity
  startDate: string; // local YYYY-MM-DD, day 1 of the 30
  createdAt: string; // ISO timestamp
}

export interface Targets {
  bmr: number;
  tdee: number;
  calorieTarget: number; // rounded to nearest 10
  proteinFloorG: number; // rounded to nearest 5
  stepTarget: number;
  floorApplied: boolean; // true if the safety floor raised the target
}

export interface Ingredient {
  name: string;
  qty: number; // amount for ONE serving
  unit: string; // oz | cup | tbsp | tsp | count | scoop | can | bag | bottle | pouch
  aisle: Aisle;
}

export interface Meal {
  id: string;
  name: string;
  slot: MealSlot;
  alsoFits?: MealSlot[];
  prepMinutes: number;
  calories: number;
  proteinG: number;
  carbs: number; // grams, integer
  fat: number; // grams, integer
  fiber: number; // grams, integer
  tags: MealTag[];
  ingredients: Ingredient[];
  steps: string[];
  emoji?: string;
  /** For a person's own recipe: how many of its servings one planned portion holds. */
  servingScale?: number;
  /** Wraps, bowls, shakes, and other plated single units. Swap scaling may only use 1×, or 2× for snacks. */
  singleUnit?: boolean;
}

export interface FastFoodOrder {
  id: string;
  chain: string;
  order: string;
  calories: number; // approximate, must be under 600
  proteinG: number;
  vegetarian: boolean;
  containsPork: boolean;
  tip?: string;
}

export interface PlannedMeal {
  slot: MealSlot;
  mealId: string; // current meal (changes on swap)
  originalMealId: string; // meal assigned by the generator
  swapCount: number;
  eaten: boolean;
  fastFoodOrderId?: string; // set if replaced with a bailout order
}

export interface DailyPlan {
  dayNumber: number; // 1–30
  date: string; // local YYYY-MM-DD
  meals: PlannedMeal[];
}

export interface DailyLog {
  date: string;
  steps?: number;
  stepsDone: boolean; // steps >= target OR user tapped "Mark steps done"
  weightKg?: number;
  forgiven?: boolean;
  // Optional extras. They never affect the streak or whether a day is complete.
  water?: number; // legacy bottles 0–4; kept so older logs still load
  waterOz?: number; // ounces; canonical intake for the upgraded tracker
  waterAdds?: number[]; // recent additions in oz, used by Undo
  workout?: boolean;
  extraFoods?: LoggedFood[];
}

export interface GroceryItem {
  key: string; // normalized name + "|" + unit
  name: string;
  qty: number;
  unit: string;
  aisle: Aisle;
  checked: boolean;
  mealIds: string[];
}

/** One answered plan check-in. */
export interface Adjustment {
  decidedOn: string;
  startsOn: string; // the day after, so meals already eaten never change
  approved: boolean;
  calorieTarget: number;
  stepTarget: number;
}

export interface AppState {
  version: number;
  access: "none" | "demo" | "paid"; // a copy of the server's answer, for offline use
  planId: string; // changes with every newly made plan; "" without one
  profile: UserProfile | null;
  targets: Targets | null;
  plan: DailyPlan[];
  logs: Record<string, DailyLog>; // keyed by date
  groceryChecks: Record<string, boolean>; // weekIndex + ":" + item.key
  adjustments: Adjustment[]; // oldest first
  favoriteMealIds: string[]; // hearted library meals; default []
  foodDislikes: string[]; // saved dislike terms and legacy category ids; default []
  foodLikes: string[]; // saved like terms and legacy preference ids; default []
  customRecipes: CustomRecipe[]; // user recipes; default []
  recipePlanMode: RecipePlanMode | null; // null = not chosen yet, see recipePlanMode()
  pastRecipes?: CustomRecipe[]; // deleted, but still on days already lived
  recipePlanUnsent?: boolean; // chosen on this device, not on the account yet
  recipesChanged?: boolean; // recipes were added, edited, or pinned since the plan was made
  cycleNumber: number; // 1 for the first 30 days; default 1
  cycleStartDate: string; // local YYYY-MM-DD, day 1 of the active cycle
  waterTargetOz: number | null; // null = auto-suggest from weight
  waterUnit: WaterUnit;
  workoutMode: WorkoutMode;
  workoutLogs: WorkoutLog[];
  reviewPromptShownAt: string | null;
  reviewPromptDismissCount: number;
  reviewPromptLastDismissedAt: string | null;
  reviewSubmittedAt: string | null;
  settings: {
    installBannerDismissed: boolean;
    demoPillDismissed: boolean;
    notifications: NotificationPrefs;
  };
}
