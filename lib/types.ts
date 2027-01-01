import type { CustomRecipe } from "./logic/customRecipes";
import type { Taste } from "./logic/taste";
import type { RecipePlanMode } from "./logic/recipePlan";
import type { LoggedFood } from "./logic/loggedFood";
import type { WaterUnit } from "./logic/water";
import type { WorkoutLog, WorkoutMode } from "./logic/workouts";

export type Sex = "female" | "male";
export type UnitSystem = "imperial" | "metric";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "very";
/** Which proteins lunches and dinners lean on. See lib/eatingStyle.ts. */
export type DietPreference = "everything" | "beef_lover" | "chicken_lover" | "vegetarian";
/** What a meal is built around. Turkey counts as chicken. */
export type MealProtein = "beef" | "chicken" | "seafood" | "pork" | "vegetarian";
export type Pace = "gentle" | "steady" | "faster";
export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack";
export type Aisle = "meat_deli" | "dairy_eggs" | "produce" | "pantry_frozen";
export type MealTag = "vegetarian" | "microwave_only" | "contains_pork" | "no_cook" | "high_protein" | "quick" | "treat";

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
  /** Settings: plan lunches and dinners that are fast to make. */
  quickMeals?: boolean;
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
  /** What that amount weighs, when we know. */
  grams?: number;
}

export interface Meal {
  id: string;
  name: string;
  slot: MealSlot;
  alsoFits?: MealSlot[];
  /** How many servings the whole recipe makes. Amounts and calories here are for one. */
  recipeServings?: number;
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
  /** What a library meal is built around. A person's own recipes leave it out. */
  protein?: MealProtein;
  /** A file under /public. Without one the card shows the emoji. */
  photo?: string;
  /** Taken out of the library, but still on days that name it. */
  retired?: boolean;
  /** For a person's own recipe: how many of its servings one planned portion holds. */
  servingScale?: number;
  /** Wraps, bowls, shakes, and other plated single units. Swap scaling may only use 1×, or 2× for snacks. */
  singleUnit?: boolean;
}

export interface FastFoodOrder {
  id: string;
  chain: string;
  order: string;
  calories: number; // approximate
  proteinG: number;
  carbs?: number;
  fat?: number;
  fiber?: number;
  vegetarian: boolean;
  containsPork: boolean;
  containsSeafood?: boolean;
  protein?: MealProtein;
  /** Only sold in the morning. */
  breakfastOnly?: boolean;
  /** Exactly what to ask for. */
  tip?: string;
  /** When the chain's own numbers were last read (YYYY-MM-DD). */
  checked?: string;
  retired?: boolean;
}

export interface PlannedMeal {
  slot: MealSlot;
  mealId: string; // current meal (changes on swap)
  originalMealId: string; // meal assigned by the generator
  swapCount: number;
  eaten: boolean;
  fastFoodOrderId?: string; // set if replaced with a fast food order or a quick estimate
  /** Servings, when the rest of a day was resized after eating off plan. Otherwise worked out from the day. */
  portion?: number;
  /** Cook once, eat twice: this dinner makes two plates, or this lunch is the second one. Worked out by lib/batch.ts. */
  batchRole?: "cook" | "leftover";
  /** Plates the cooked dinner makes. */
  batchCount?: number;
  /** The day number a leftover was cooked on. */
  batchFromDay?: number;
}

export interface DailyPlan {
  dayNumber: number; // 1–30
  date: string; // local YYYY-MM-DD
  meals: PlannedMeal[];
}

export interface OffPlanEat {
  slot: MealSlot;
  what: { orderId: string } | { mealId: string };
}

export interface OffPlanDay {
  before: DailyPlan;
  /** The day right after the latest change, to tell what the person changed themselves since. */
  after: DailyPlan;
  eats: OffPlanEat[];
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
  key: string; // the food's key, see lib/logic/storeFoods.ts
  name: string;
  qty: number;
  unit: string;
  aisle: Aisle;
  checked: boolean;
  mealIds: string[];
  /** The same amount as the kitchen counts it. */
  food: { key: string; name: string; aisle: Aisle; qty: number; unit: string };
  /** How much of the week's need is taken care of once this line is ticked, in the kitchen's unit. */
  covers?: number;
  /** The first and last day a meal still to come needs it. */
  neededFrom?: string;
  neededOn?: string;
}

/** One food at home. */
export interface StockItem {
  name: string;
  /** What is left, in `unit`. Zero once it is used up. */
  qty: number;
  /** "g" for anything we can weigh, "ml" for other liquids, else what it is counted in. */
  unit: string;
  aisle: Aisle;
  boughtOn: string; // local YYYY-MM-DD
  frozenOn?: string;
  /** The last thing that changed it, so taking that back is exact. */
  last?: { id: string; qty: number; boughtOn?: string; frozenOn?: string };
  /**
   * What each ticked grocery line stands for, by week of the plan. `covers`: how much of that week's need is taken care
   * of. `bought`: what the line added, so taking it back is exact.
   */
  lists?: Record<string, StockLine>;
}

export interface StockLine {
  covers: number;
  bought: number;
  /** A new plan took the tick, not the person: the food is still at home for that week, and only what is missing is asked for. */
  cleared?: true;
  /** What a cleared line stood for when it was ticked again, so taking that tick back only returns the second purchase. */
  kept?: { covers: number; bought: number };
}

/** One answered plan check-in. */
export interface Adjustment {
  decidedOn: string;
  startsOn: string; // the day after, so meals already eaten never change
  approved: boolean;
  calorieTarget: number;
  stepTarget: number;
}

export type PlateSize = "small" | "regular" | "large";

/** Somebody else who eats this person's dinners. */
export interface HouseholdPerson {
  id: string;
  /** What to call them. Empty until somebody types one. */
  name: string;
  plate: PlateSize;
  /** The same words and ids as foodDislikes. */
  avoid: string[];
  vegetarian?: boolean;
  /** The cook said they may add this person's name and food preferences. Without it neither is kept. */
  permitted?: boolean;
  /** Uses the app with their own account. When they leave, they go from here too. */
  joined?: boolean;
}

/** Who this person cooks for. Missing: only themselves. Three others at most. */
export interface Household {
  people: HouseholdPerson[];
  /** Dinner is always for everyone. These are extra. */
  breakfast?: boolean;
  lunch?: boolean;
  /** Their own first name, for the people they invite. */
  me?: string;
  /** Somebody was invited, so there is something to ask the server about. */
  invited?: boolean;
}

/** What the server says about a person who joined with their own account. */
export interface LinkedPerson {
  name: string;
  avoid: string[];
  vegetarian?: boolean;
  /** What they have for dinner, by date: the meal and how many servings, from their own plan. */
  dinners: Record<string, [mealId: string, portion: number]>;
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
  /** Thumbs up and down on meals. */
  taste?: Taste;
  /** A thumb since the coming weeks were last planned. On this device only. */
  tasteWaiting?: boolean;
  foodLikes: string[]; // saved like terms and legacy preference ids; default []
  customRecipes: CustomRecipe[]; // user recipes; default []
  recipePlanMode: RecipePlanMode | null; // null = not chosen yet, see recipePlanMode()
  pastRecipes?: CustomRecipe[]; // deleted, but still on days already lived
  recipePlanUnsent?: boolean; // chosen on this device, not on the account yet
  recipesUnsent?: string[]; // ids saved on this device that the account does not have yet
  recipeDeletesUnsent?: string[]; // ids deleted on this device that the account still has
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
  /** Food at home, by food. Kept up by shopping and eating, never shown as a list to manage. */
  stock?: Record<string, StockItem>;
  /** Days followed in the months before this plan, see daysFollowed in lib/progress.ts. */
  followedBefore?: number;
  household?: Household;
  /** People who joined, by HouseholdPerson.id. Only on this device: the server knows it. */
  linked?: Record<string, LinkedPerson>;
  /** For a person who joined somebody's household: the shared dinners on their plan, by date. */
  sharedDinners?: Record<string, string>;
  /** Days with "I ate something else" on them, as they were before. Stays on this device, see lib/undoOffPlan.ts. */
  offPlan?: Record<string, OffPlanDay>;
  /** Dinners that were ticked, by date: the dish, and the plates it was cooked for. Stays on this device, see lib/batch.ts. */
  cooked?: Record<string, { mealId: string; plates: 1 | 2 }>;
  settings: {
    installBannerDismissed: boolean;
    /** They have said how many they cook for. */
    householdAsked?: boolean;
    demoPillDismissed: boolean;
    /** The latest automatic change of targets, shown on Today until they tap "Got it". */
    newTargets?: NewTargets | null;
    /** Complete days in a row up to the end of the last 30 days. */
    streak?: { through: string; days: number };
  };
}

export type NewTargetsWhy = "new_weight" | "held_steady" | "more_steps" | "losing_fast" | "reached_goal" | "no_weigh_in";
export interface NewTargets {
  on: string;
  why: NewTargetsWhy;
  /** The weight it was worked out from. */
  kg?: number;
  before: Pick<Targets, "calorieTarget" | "proteinFloorG" | "stepTarget">;
  after: Pick<Targets, "calorieTarget" | "proteinFloorG" | "stepTarget">;
  /** Set when a new 30 days started. */
  month?: number;
}
