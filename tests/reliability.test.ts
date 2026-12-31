import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { listSwapOptions, findSwap, generatePlan, getMeal, mealsForPlan, passesDietFilter, setCustomMeals } from "@/lib/plan";
import { calcTargets } from "@/lib/calc";
import { MEALS } from "@/lib/data/meals";
import { STAPLES } from "@/lib/data/staples";
import { applyLocalQuiz, rebuildUpcomingPlan } from "@/lib/demoPlan";
import { customRecipesToMeals, type CustomRecipe } from "@/lib/logic/customRecipes";
import { DISLIKE_CHIPS, filterMealsForSlot, MAX_PREFS, mealIsDisliked } from "@/lib/logic/foodPrefs";
import { dueSends, normalizePushPreferences } from "@/lib/logic/pushSchedule";
import { dayPortions } from "@/lib/portions";
import { raiseProtein } from "@/lib/protein";
import { emptyState } from "@/lib/state";
import { isAppState } from "@/lib/storage/validate";
import type { DietPreference, UserProfile } from "@/lib/types";
import { shouldReloadOnControllerChange } from "@/lib/update";
import { DELETED_NOTICE_KEY, takeDeletedNotice, wipeDevice } from "@/lib/wipeDevice";
import { fetchAccess, fetchPlan } from "@/lib/api";
import { failureText, NEEDS_LIKES } from "@/components/ui/Toast";

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

describe("service worker takes over without a reload", () => {
  it("never reloads when the first worker claims the page", () => {
    expect(shouldReloadOnControllerChange({ hadController: false, updateRequested: false })).toBe(false);
  });
  it("does not reload when an update takes over by itself, only after Refresh was tapped", () => {
    expect(shouldReloadOnControllerChange({ hadController: true, updateRequested: false })).toBe(false);
    expect(shouldReloadOnControllerChange({ hadController: true, updateRequested: true })).toBe(true);
  });
  it("keeps new workers waiting until then, and refreshes pages from the server", () => {
    const sw = read("public/sw.js");
    expect(sw.slice(sw.indexOf('"install"'), sw.indexOf('"message"'))).not.toContain("skipWaiting()");
    expect(sw).toContain("fetch(request)");
    const banner = read("components/UpdateBanner.tsx");
    expect(banner.indexOf("shouldReloadOnControllerChange({")).toBeLessThan(banner.indexOf("window.location.reload()"));
  });
});

describe("a deleted account leaves nothing on the device", () => {
  const box = () => {
    const data = new Map<string, string>();
    return { data, clear: () => data.clear(), getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
  };
  afterEach(() => vi.unstubAllGlobals());

  it("wipes storage, databases, caches and the push subscription, then explains itself once", async () => {
    const localStorage = box();
    const sessionStorage = box();
    for (const key of ["autopilot30:v1", "easylean:onboarding-draft", "easylean:ref", "anything"]) localStorage.setItem(key, "secret");
    sessionStorage.setItem("autopilot30:demo", "1");
    const dropped: string[] = [];
    const unsubscribe = vi.fn(async () => true);
    vi.stubGlobal("window", { localStorage, sessionStorage });
    vi.stubGlobal("caches", { keys: async () => ["autopilot30-v6", "other"], delete: async (n: string) => dropped.push(`cache ${n}`) });
    vi.stubGlobal("indexedDB", { databases: async () => [{ name: "plans" }], deleteDatabase: (n: string) => dropped.push(`db ${n}`) });
    vi.stubGlobal("navigator", { serviceWorker: { getRegistration: async () => ({ pushManager: { getSubscription: async () => ({ unsubscribe }) } }) } });
    await wipeDevice();
    expect(localStorage.data.size).toBe(0);
    expect([...sessionStorage.data.keys()]).toEqual([DELETED_NOTICE_KEY]);
    expect(dropped.sort()).toEqual(["cache autopilot30-v6", "cache other", "db plans"]);
    expect(unsubscribe).toHaveBeenCalledOnce();
    expect(takeDeletedNotice(sessionStorage)).toBe(true);
    expect(takeDeletedNotice(sessionStorage)).toBe(false);
  });

  it("does not hang when a browser service never answers", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("window", { localStorage: box(), sessionStorage: box() });
    vi.stubGlobal("caches", { keys: () => new Promise(() => {}) });
    const done = wipeDevice();
    await vi.advanceTimersByTimeAsync(2_000);
    await done;
    vi.useRealTimers();
  });

  it("tells the server whose data is on the device, and the app acts on the answer", async () => {
    const ask = vi.fn(async (_path: string, _init: RequestInit) => Response.json({ paid: false, user: null, deleted: true }));
    vi.stubGlobal("fetch", ask);
    expect((await fetchAccess("11111111-1111-4111-8111-111111111111"))?.deleted).toBe(true);
    expect(ask.mock.calls[0][1].headers).toEqual({ "X-Device-User": "11111111-1111-4111-8111-111111111111" });
    const store = read("lib/store.tsx");
    expect(store).toContain("fetchAccess(mark.current?.user)");
    expect(store).toMatch(/mustWipe\(access\)\) \{[\s\S]{0,140}await forgetEverything\(\);\s+window\.location\.assign\("\/"\)/);
    expect(read("components/account/DeletedNotice.tsx")).toContain("Your account was deleted");
    expect(read("components/layout/SiteShell.tsx")).toContain("<DeletedNotice />");
  });
});

describe("reminder times", () => {
  const prefs = (over: object = {}) => normalizePushPreferences({ timezone: "America/New_York", morningSummary: false, afternoonCheckin: false, eveningNudge: false, weekReady: false, tonightDinner: false, mealReminders: true, ...over });
  /** Every five-minute run of one day, and what each would send. */
  const day = (p: ReturnType<typeof prefs>, start: string, runs = 288, every = 5) =>
    Array.from({ length: runs }, (_, i) => new Date(Date.parse(start) + i * every * 60_000)).flatMap((at) => dueSends(p, at, 15).map((d) => ({ ...d, at: at.toISOString() })));

  it("is due within five minutes of the chosen local time, in any time zone", () => {
    for (const [timezone, utc] of [["America/New_York", "17:07"], ["Asia/Kolkata", "06:37"], ["Pacific/Auckland", "23:07"]] as const) {
      const first = day(prefs({ timezone, lunchTime: "12:07", breakfastTime: "09:00", dinnerTime: "18:00" }), "2027-01-10T00:00:00Z").find((d) => d.slot === "lunch")!;
      const late = (Date.parse(first.at) - Date.parse(`2027-01-10T${utc}:00Z`)) / 60_000;
      expect(late, timezone).toBeGreaterThanOrEqual(0);
      expect(late, timezone).toBeLessThan(5);
    }
  });

  it("follows daylight saving time", () => {
    const p = prefs({ lunchTime: "12:30" });
    expect(dueSends(p, new Date("2027-03-13T17:30:00Z"), 5)).toEqual([{ slot: "lunch", date: "2027-03-13" }]);
    expect(dueSends(p, new Date("2027-03-15T16:30:00Z"), 5)).toEqual([{ slot: "lunch", date: "2027-03-15" }]);
  });

  it("keeps opted-out reminders silent", () => {
    expect(day(prefs({ enabled: false }), "2027-01-10T00:00:00Z")).toEqual([]);
    expect(day(prefs({ mealReminders: false, useSoon: false }), "2027-01-10T00:00:00Z")).toEqual([]);
    expect(day(prefs({ mealReminders: false }), "2027-01-10T00:00:00Z").every((d) => d.slot === "use_soon")).toBe(true);
  });

  it("holds late reminders in quiet hours, but keeps a time the person picked there", () => {
    const at = (time: string, p: object) => dueSends(prefs({ timezone: "UTC", ...p }), new Date(`2027-01-11T${time}:00Z`), 15).map((d) => d.slot);
    expect(at("20:56", { lunchTime: "20:55" })).toEqual(["lunch"]);
    expect(at("21:03", { lunchTime: "20:55" })).toEqual(["lunch"]);
    expect(at("21:03", { lunchTime: "20:55", quietStart: "21:00", quietEnd: "07:00" })).toEqual([]);
    expect(at("06:02", { mealReminders: false, morningSummary: true, morningTime: "06:00" })).toEqual(["morning_summary"]);
    expect(at("06:02", { mealReminders: false, useSoon: false, hydrationNudge: true, hydrationTime: "06:00" })).toEqual([]);
  });

  it("counts a reminder sent just after midnight for the day it belongs to", () => {
    const p = prefs({ timezone: "UTC", mealReminders: false, useSoon: false, eveningNudge: true, eveningTime: "23:58" });
    expect(dueSends(p, new Date("2027-01-12T00:03:00Z"), 15)).toEqual([{ slot: "evening_nudge", date: "2027-01-11" }]);
  });
});

describe("disliked foods are never planned", () => {
  const profile = (over: Partial<UserProfile>): UserProfile => ({
    id: "u", units: "imperial", sex: "female", age: 35, heightCm: 165, startWeightKg: 80, goalWeightKg: 70, activityLevel: "light", pace: "steady",
    dietPreference: "everything", mealsPerDay: 3, startDate: "2027-01-01", createdAt: "2027-01-01T00:00:00Z", ...over,
  } as UserProfile);
  const DIETS: DietPreference[] = ["everything", "beef_lover", "chicken_lover", "vegetarian"];
  /** Same numbers on every run, so a failure can be repeated. */
  const random = (seed: number) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const words = [...new Set([
    ...DISLIKE_CHIPS.map((c) => c.id as string),
    ...[...MEALS, ...STAPLES].flatMap((m) => m.ingredients.map((i) => i.name)),
    "chicken", "turkey", "beef", "shrimp", "salmon", "tuna", "cod", "pork",
  ])];
  const recipe = { id: "cr-11111111-1111-4111-8111-111111111111", title: "Chicken soup", servings: 2, prepMinutes: 20, calories: 420, proteinG: 38, carbs: 30, fat: 12, fiber: 4, slot: "dinner", ingredients: [{ name: "Chicken breast", qty: 6, unit: "oz", aisle: "meat_deli" }], steps: ["Cook."], source: "manual", createdAt: "2027-01-01T00:00:00Z" } as unknown as CustomRecipe;

  it("holds for 150 random people, their protein fix and their swaps", () => {
    let planned = 0;
    for (let n = 0; n < 150; n++) {
      const next = random(n + 1);
      const howMany = Math.floor(next() ** 2 * 60);
      const foodDislikes = Array.from({ length: howMany }, () => words[Math.floor(next() * words.length)]);
      const favorites = MEALS.filter(() => next() < 0.1).map((m) => m.id);
      const recipes = next() < 0.3 ? [recipe] : [];
      const person = profile({ dietPreference: DIETS[n % 4], mealsPerDay: next() < 0.5 ? 2 : 3 });
      setCustomMeals(recipes);
      const meals = mealsForPlan(recipes);
      const context = `seed ${n + 1}: ${foodDislikes.join(", ")}`;
      const first = generatePlan(person, meals, favorites, { favoriteMealIds: favorites, foodDislikes });
      const plan = raiseProtein(first, person, calcTargets(person), favorites, foodDislikes, []);
      if (!first.length) {
        // Only when there is truly nothing: no meal and no staple is left.
        expect([...meals, ...STAPLES].filter((m) => passesDietFilter(m, person.dietPreference) && !mealIsDisliked(m, foodDislikes)), context).toEqual([]);
        continue;
      }
      planned += 1;
      if (recipes.length) expect(customRecipesToMeals(recipes)).toHaveLength(1);
      const known = new Map([...MEALS, ...STAPLES, ...customRecipesToMeals(recipes)].map((m) => [m.id, m]));
      for (const day of plan) {
        expect(day.meals.length, context).toBe(person.mealsPerDay + 1);
        for (const { mealId, originalMealId } of day.meals) {
          expect(mealIsDisliked(known.get(mealId)!, foodDislikes), `${mealId} ${context}`).toBe(false);
          expect(mealIsDisliked(known.get(originalMealId)!, foodDislikes), context).toBe(false);
        }
      }
      for (const { slot } of plan[0].meals) {
        for (const option of listSwapOptions(plan[0], slot, person, meals, { foodDislikes })) expect(mealIsDisliked(option, foodDislikes), context).toBe(false);
        const swap = findSwap(plan[0], slot, person, meals, { foodDislikes });
        if (swap) expect(mealIsDisliked(swap, foodDislikes), context).toBe(false);
      }
    }
    expect(planned).toBeGreaterThan(100);
  });

  it("falls back in order: repeat what is liked, borrow from other slots, then a staple", () => {
    const fits = (slot: string) => (m: (typeof MEALS)[number]) => m.slot === slot || !!m.alsoFits?.includes(slot as never);
    const breakfasts = MEALS.filter(fits("breakfast"));
    const keep = breakfasts[0];
    const one = filterMealsForSlot([keep, ...MEALS.filter((m) => m.slot === "dinner")], fits("breakfast"), [], "breakfast", STAPLES);
    expect(one).toEqual([keep]);
    const dinners = MEALS.filter((m) => !fits("breakfast")(m) && !fits("snack")(m));
    expect(filterMealsForSlot(dinners, fits("breakfast"), [], "breakfast", STAPLES).every((m) => dinners.includes(m))).toBe(true);
    const snacks = filterMealsForSlot(dinners, fits("snack"), [], "snack", STAPLES);
    expect(Math.max(...snacks.map((m) => m.calories))).toBeLessThanOrEqual(Math.min(...dinners.filter((m) => !snacks.includes(m)).map((m) => m.calories)));
    expect(filterMealsForSlot([], fits("lunch"), [], "lunch", STAPLES)).toEqual(STAPLES);
    expect(filterMealsForSlot([], fits("lunch"), ["Black beans"], "lunch", STAPLES).map((m) => m.id)).not.toContain("staple-rice-beans");
  });

  /** At most the 40 dislikes the app allows, which rule out the whole library but not every staple. */
  const pickyOf = () => {
    const chosen: string[] = [];
    const left = () => MEALS.filter((m) => !mealIsDisliked(m, chosen));
    const safe = STAPLES.find((m) => m.id === "staple-fruit")!;
    while (left().length) {
      const meals = left();
      const terms = [...new Set(meals.flatMap((m) => m.ingredients.map((i) => i.name)))].filter((t) => !mealIsDisliked(safe, [t]));
      const hits = (t: string) => meals.filter((m) => mealIsDisliked(m, [t])).length;
      chosen.push(terms.reduce((best, t) => (hits(t) > hits(best) ? t : best)));
    }
    expect(chosen.length).toBeLessThanOrEqual(MAX_PREFS);
    return chosen;
  };

  it("plans staples for somebody who dislikes the whole library, and the app accepts that plan", () => {
    const foodDislikes = pickyOf();
    for (const dietPreference of DIETS) {
      const { id: _id, startDate: _start, createdAt: _made, ...answers } = profile({ dietPreference });
      const made = applyLocalQuiz(emptyState(), answers, "2027-01-01", false, "u", { foodDislikes });
      if (typeof made === "string") throw new Error(made);
      expect(made.plan).toHaveLength(30);
      expect(made.plan.flatMap((d) => d.meals).every((m) => m.mealId.startsWith("staple-"))).toBe(true);
      expect(isAppState(made)).toBe(true);
      const kcal = made.plan[0].meals.reduce((sum, m) => sum + getMeal(m.mealId).calories * dayPortions(made.plan[0], made.targets!.calorieTarget)[m.slot].portion, 0);
      expect(kcal).toBeGreaterThanOrEqual(made.targets!.calorieTarget);
    }
  });

  it("asks for more likes when nothing is left, and keeps the plan there was", async () => {
    const foodDislikes = [...MEALS, ...STAPLES].flatMap((m) => m.ingredients.map((i) => i.name));
    const { id: _id, startDate: _start, createdAt: _made, ...answers } = profile({});
    expect(applyLocalQuiz(emptyState(), answers, "2027-01-01", false, "u", { foodDislikes })).toBe("needs_likes");
    const before = applyLocalQuiz(emptyState(), answers, "2027-01-01", false, "u");
    if (typeof before === "string") throw new Error(before);
    expect(rebuildUpcomingPlan(before, "2027-01-03", before.profile!, { foodDislikes })).toBe("needs_likes");
    expect(failureText("needs_likes")).toBe(NEEDS_LIKES);
    expect(NEEDS_LIKES).toBe("The foods you avoid rule out every meal we can plan. Remove a few of them, or change your eating style, and try again.");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "needs_likes" }, { status: 422 })));
    expect(await fetchPlan(answers as never)).toBe("needs_likes");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "below_healthy_weight" }, { status: 422 })));
    expect(await fetchPlan(answers as never)).toBe("unhealthy");
    vi.unstubAllGlobals();
  });

  it("has staples for every diet that add up", () => {
    for (const meal of STAPLES) {
      for (const diet of DIETS) expect(passesDietFilter(meal, diet)).toBe(true);
      expect(Math.abs(meal.proteinG * 4 + meal.carbs * 4 + meal.fat * 9 - meal.calories), meal.name).toBeLessThan(40);
    }
  });
});
