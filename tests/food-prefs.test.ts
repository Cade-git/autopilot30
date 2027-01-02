import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FoodPrefEditor } from "@/components/food/FoodPrefEditor";
import { ToastProvider } from "@/components/ui/Toast";
import { fetchPlan, postSync } from "@/lib/api";
import { calcTargets } from "@/lib/calc";
import { STORAGE_KEY } from "@/lib/config";
import { setLibrary } from "@/lib/data/library";
import { MEALS } from "@/lib/data/meals";
import { STAPLES } from "@/lib/data/staples";
import { rebuildUpcomingPlan } from "@/lib/demoPlan";
import { createDemoState } from "@/lib/demoSeed";
import { prepareFoodChipTap } from "@/components/food/foodPrefChipTap";
import { createFoodPrefAutosave, FOOD_PREF_AUTOSAVE_MS } from "@/lib/logic/foodPrefAutosave";
import {
  clearFoodPrefPlanPending,
  createFoodPrefPlanRegen,
  createFoodPrefPlanResume,
  FOOD_PREF_PLAN_PENDING_KEY,
  markFoodPrefPlanPending,
  readFoodPrefPlanMarker,
  readFoodPrefPlanPending,
  shouldClearFoodPrefPlanMarker,
  shouldRetryFoodPrefPlan,
} from "@/lib/logic/foodPrefPlan";
import { parseRetryAfterMs, rateLimitRetryMs } from "@/lib/syncRetry";
import {
  COMMON_FOODS,
  extraSavedFoods,
  foodPickerFoods,
  openingFoods,
} from "@/lib/logic/foodPicker";
import {
  applyFoodPrefAdd,
  canonicalFoodTerm,
  CURATED_FOOD_STAPLES,
  foodPrefCatalog,
  mealAllowedByPrefs,
  mealLikeScore,
  mealMatchesDislike,
  mealMatchesLike,
  mealMatchesNormalizedTerm,
  normalizedMealSearchText,
  normalizeFoodTerm,
  parseFoodEntries,
} from "@/lib/logic/foodPrefs";
import { generatePlan, getMeal, listSwapOptions } from "@/lib/plan";
import { emptyState } from "@/lib/state";
import { localStorageAdapter } from "@/lib/storage/localStorageAdapter";
import { bundledLibrary } from "@/lib/server/library";
import { isAppState } from "@/lib/storage/validate";
import { fromEntries, toEntries } from "@/lib/sync";
import { lbToKg } from "@/lib/units";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

const PROFILE = { dietPreference: "everything" as const, mealsPerDay: 3 as const, startDate: "2027-01-01" };

describe("food dislikes", () => {
  it("matches category synonyms and custom exclusions", () => {
    const base = getMeal("el001");
    const dish = (name: string, ...foods: string[]) => ({ ...base, name, ingredients: foods.map((food) => ({ name: food, qty: 1, unit: "oz", aisle: "produce" as const })) });
    const cases: [ReturnType<typeof dish>, string][] = [
      [dish("Salmon plate", "Salmon fillet"), "fish_seafood"], [dish("Tuna wrap", "Canned tuna"), "fish_seafood"], [dish("Bowl", "Plain nonfat Greek yogurt"), "dairy"],
      [dish("Scramble", "Large eggs"), "eggs"], [dish("Snack", "Almonds"), "nuts"], [dish("Toast", "Whole-wheat bread"), "gluten"],
      [dish("Toast", "Avocado"), "avocado"], [dish("Bowl", "Chicken breast"), "chicken"], [dish("Stir-fry", "Firm tofu"), "tofu_soy"], [dish("Bowl", "Pork tenderloin"), "pork"],
    ];
    for (const [meal, dislike] of cases) expect(mealMatchesDislike(meal, dislike), `${meal.name}: ${dislike}`).toBe(true);
    const chicken = dish("Chicken bowl", "Chicken breast", "Cooked white rice");
    expect(mealMatchesDislike(chicken, "pork")).toBe(false);
    expect(mealMatchesDislike(chicken, "cilantro")).toBe(false);
    expect(mealMatchesDislike({ ...chicken, name: "Cilantro chicken bowl" }, "cilantro")).toBe(true);
  });

  it("never recommends disliked meals in the 30-day plan or swaps", () => {
    const prefs = { foodDislikes: ["fish_seafood", "dairy"], foodLikes: [] as string[] };
    const plan = generatePlan(PROFILE, MEALS, [], prefs);
    for (const day of plan) {
      for (const planned of day.meals) {
        expect(mealAllowedByPrefs(getMeal(planned.mealId), prefs.foodDislikes)).toBe(true);
      }
      for (const swap of listSwapOptions(day, "lunch", { dietPreference: "everything" }, MEALS, prefs)) expect(mealAllowedByPrefs(swap, prefs.foodDislikes)).toBe(true);
    }
  });

  it("plans nothing rather than a disliked food when everything is excluded", () => {
    const everyIngredient = [...MEALS, ...STAPLES].map((m) => m.ingredients[0].name);
    expect(generatePlan(PROFILE, MEALS, [], { foodDislikes: everyIngredient })).toEqual([]);
  });
});

describe("food likes", () => {
  it("boosts liked meals in plan generation and swap ranking", () => {
    const likes = ["chicken"];
    const plain = generatePlan(PROFILE);
    const boosted = generatePlan(PROFILE, MEALS, [], { foodLikes: likes });
    const count = (plan: typeof plain) => plan.flatMap((d) => d.meals).filter((m) => mealLikeScore(getMeal(m.mealId), likes) > 0).length;
    expect(count(boosted)).toBeGreaterThan(count(plain));

    const [day] = generatePlan(PROFILE);
    const lunch = getMeal(day.meals.find((m) => m.slot === "lunch")!.mealId);
    const liked = MEALS.find((m) => m.id !== lunch.id && mealLikeScore(m, likes) > 0 && Math.abs(m.calories - lunch.calories) <= 75 && (m.slot === "lunch" || m.alsoFits?.includes("lunch")));
    if (liked) {
      const [swap] = listSwapOptions(day, "lunch", { dietPreference: "everything" }, MEALS, { foodLikes: likes });
      expect(swap && mealLikeScore(swap, likes)).toBeGreaterThan(0);
    }
  });
});

describe("food preference persistence", () => {
  it("defaults to empty arrays and round-trips through sync entries", () => {
    expect(emptyState().foodDislikes).toEqual([]);
    expect(emptyState().foodLikes).toEqual([]);
    const state = { ...emptyState(), foodDislikes: ["dairy", "cilantro"], foodLikes: ["chicken"] };
    expect(isAppState(state)).toBe(true);
    const entries = toEntries({ ...state, access: "paid", planId: "plan-1", profile: null, targets: null });
    expect(entries.foodDislikes).toEqual(["dairy", "cilantro"]);
    const restored = fromEntries(entries, emptyState());
    expect(restored.foodDislikes).toEqual(["dairy", "cilantro"]);
    expect(restored.foodLikes).toEqual(["chicken"]);
  });
});

describe("ConnecTable food term normalizer", () => {
  it("strips accents, lowercases, maps garbanzo synonyms, and singularizes", () => {
    expect(normalizeFoodTerm("  Jalapeño  ")).toBe("jalapeno");
    expect(normalizeFoodTerm("Garbanzos")).toBe("chickpea");
    expect(normalizeFoodTerm("garbanzo beans")).toBe("chickpea");
    expect(normalizeFoodTerm("chick-peas")).toBe("chickpea");
    expect(normalizeFoodTerm("Chick Peas")).toBe("chickpea");
    expect(normalizeFoodTerm("Berries")).toBe("berry");
    expect(normalizeFoodTerm("Tomatoes")).toBe("tomato");
    expect(normalizeFoodTerm("Eggs")).toBe("egg");
    expect(normalizeFoodTerm("asparagus")).toBe("asparagu");
    expect(normalizeFoodTerm("hummus")).toBe("hummu");
  });

  it("matches meals through accents, plurals, and garbanzo synonyms", () => {
    const salad = { ...getMeal("el001"), name: "Greek salad", ingredients: [{ name: "Canned chickpeas", qty: 1, unit: "cup", aisle: "pantry_frozen" as const }] };
    const salmon = { ...salad, name: "Baked salmon" };
    expect(mealMatchesNormalizedTerm(salad, "chickpeas")).toBe(true);
    expect(mealMatchesNormalizedTerm(salad, "garbanzos")).toBe(true);
    expect(mealMatchesNormalizedTerm(salad, "chick-pea")).toBe(true);
    expect(mealMatchesLike(salad, "Chickpeas")).toBe(true);
    expect(mealMatchesDislike({ ...salad, name: "Jalapeño chickpea bowl" }, "jalapeno")).toBe(true);
    expect(mealMatchesLike(salmon, "Salmon")).toBe(true);
    expect(mealMatchesDislike(salmon, "salmon")).toBe(true);
  });
});

describe("likes and dislikes editing", () => {
  it("parses comma-separated entries and ignores blanks", () => {
    expect(parseFoodEntries("chicken, rice")).toEqual(["chicken", "rice"]);
    expect(parseFoodEntries(" salmon , , beans ")).toEqual(["salmon", "beans"]);
  });

  it("adds comma-separated foods and keeps likes and dislikes mutually exclusive", () => {
    const added = applyFoodPrefAdd([], ["Rice", "Onion"], "likes", "chicken, rice");
    expect(added.likes.map((item) => item.toLowerCase())).toEqual(["chicken", "rice"]);
    expect(added.dislikes).toEqual(["Onion"]);

    const flipped = applyFoodPrefAdd(added.likes, added.dislikes, "dislikes", "Chicken");
    expect(flipped.dislikes.map((item) => item.toLowerCase())).toContain("chicken");
    expect(flipped.likes.map((item) => item.toLowerCase())).not.toContain("chicken");
  });
});

describe("dislike exclusion and like boost", () => {
  it("hard-excludes disliked foods from the 30-day plan", () => {
    const prefs = { foodDislikes: ["Salmon"], foodLikes: [] as string[] };
    const plan = generatePlan(PROFILE, MEALS, [], prefs);
    for (const day of plan) {
      for (const planned of day.meals) {
        expect(mealAllowedByPrefs(getMeal(planned.mealId), prefs.foodDislikes)).toBe(true);
        expect(mealMatchesDislike(getMeal(planned.mealId), "Salmon")).toBe(false);
      }
    }
  });

  it("plans liked foods more often, next to favorites", () => {
    const favorites = ["m01"];
    const likes = ["Chicken", "Salmon"];
    const plain = generatePlan(PROFILE);
    const boosted = generatePlan(PROFILE, MEALS, favorites, { favoriteMealIds: favorites, foodLikes: likes });
    const likedCount = (plan: typeof plain) =>
      plan.flatMap((day) => day.meals).filter((meal) => mealLikeScore(getMeal(meal.mealId), likes) > 0).length;
    expect(likedCount(boosted)).toBeGreaterThan(likedCount(plain));
  });

  it("rebuilds today onward after likes or dislikes change and keeps earlier days", () => {
    const today = "2027-01-12";
    const built = createDemoState(today);
    const past = built.plan.find((day) => day.date < today)!.meals.map((meal) => meal.mealId);
    const next = rebuildUpcomingPlan(built, today, built.profile!, { foodDislikes: ["Salmon"], foodLikes: ["Chicken"] });
    expect(next).not.toBe("unhealthy");
    if (typeof next === "string") return;
    expect(next.plan.find((day) => day.date < today)!.meals.map((meal) => meal.mealId)).toEqual(past);
    expect(next.foodDislikes).toEqual(["Salmon"]);
    expect(next.foodLikes).toEqual(["Chicken"]);
    for (const day of next.plan.filter((item) => item.date >= today)) {
      for (const planned of day.meals) {
        expect(mealMatchesDislike(getMeal(planned.mealId), "Salmon")).toBe(false);
      }
    }
  });
});

describe("ConnecTable food preference UI", () => {
  it("uses the collapsible onboarding card and an expanded settings editor", () => {
    expect(read("components/onboarding/Onboarding.tsx")).toContain("collapsible");
    expect(read("components/food/FoodPrefEditor.tsx")).toContain("Foods to avoid and likes");
    expect(read("components/food/FoodPrefEditor.tsx")).toContain('"Likes"');
    expect(read("components/food/FoodPrefEditor.tsx")).toContain('"Foods to avoid"');
    expect(read("components/food/FoodPrefEditor.tsx")).not.toContain("food-pref-category");
    expect(read("components/food/FoodPrefEditor.tsx")).not.toContain("FOOD_PICKER_CATEGORIES");
    expect(read("components/food/FoodPrefEditor.tsx")).toContain("food-pref-section");
    expect(read("components/food/FoodPrefEditor.tsx")).toContain('data-keyboard-scope=""');
    expect(read("components/food/food-pref.css")).toContain("min-height: 48px");
    expect(read("components/food/food-pref.css")).toContain("gap: 12px");
    expect(read("components/food/food-pref.css")).not.toContain("food-pref-category-title");
    expect(read("components/food/FoodPrefEditor.tsx")).toContain("Add a favorite");
    expect(read("components/food/FoodPrefEditor.tsx")).toContain("Add a food to avoid");
    expect(read("components/food/FoodPrefEditor.tsx")).toContain("maxLength={64}");
    expect(read("components/food/FoodPrefEditor.tsx")).toContain("text-[16px]");
    expect(read("app/settings/page.tsx")).toContain("Food Preferences");
    expect(read("app/settings/page.tsx")).toContain("<FoodPrefEditor");
    expect(read("app/settings/page.tsx")).toContain("autoSave");
    expect(read("app/settings/page.tsx")).toContain("onAutoSave={savePrefs}");
    expect(read("app/settings/page.tsx")).toContain("writeFoodPrefs");
    expect(read("app/settings/page.tsx")).toContain("flushSync({ keepalive: true })");
    expect(read("app/settings/page.tsx")).toContain("flushFoodPrefPlan");
    expect(read("app/settings/page.tsx")).toContain("data-keyboard-action");
    expect(read("components/food/FoodPrefEditor.tsx")).toContain('data-keyboard-action=""');
    expect(read("app/settings/page.tsx")).not.toContain("Save food preferences");
    expect(read("app/settings/page.tsx")).not.toContain("setPrefsOpen");
    expect(read("components/onboarding/Onboarding.tsx")).not.toContain("autoSave");
    expect(read("components/food/FoodPrefEditor.tsx")).toContain("autoSave = false");
    expect(read("components/food/food-pref.css")).toContain("border: 1px solid rgb(var(--accent))");
    expect(read("components/food/food-pref.css")).toContain("box-shadow: inset 0 0 0 0.5px rgb(var(--accent))");
    expect(read("components/food/food-pref.css")).toContain("box-shadow: inset 0 0 0 0.5px #d70015");
    expect(read("components/food/food-pref.css")).not.toContain("1.5px");
  });

  it("keeps chip taps from focusing search or remounting the list", () => {
    const editor = read("components/food/FoodPrefEditor.tsx");
    expect(editor).toContain('type="button"');
    expect(editor).not.toMatch(/onPointerDown=\{[^}]*preventDefault/);
    expect(editor).toContain("onMouseDown={(event) => {");
    expect(editor).toContain("if (fromTouch.current) return;");
    expect(editor).toContain("prepareFoodChipTap(event.currentTarget)");
    expect(editor).toContain("data-state={selected ? \"selected\" : \"unselected\"}");
    expect(read("components/food/foodPrefChipTap.ts")).toContain("export function prepareFoodChipTap");
    expect(read("components/food/foodPrefChipTap.ts")).toContain("search.blur()");
    expect(read("components/food/foodPrefChipTap.ts")).toContain("requestAnimationFrame");
    expect(read("components/food/foodPrefChipTap.ts")).not.toContain("search.focus()");
    expect(read("components/food/foodPrefChipTap.ts")).not.toContain("preventDefault");
    expect(editor).toContain("key={item.id}");
    expect(editor).not.toContain("inputRef.current?.focus()");
    expect(editor).not.toContain("overflow-x-auto");
    expect(editor).not.toContain("scrollIntoView");
    expect(read("components/food/food-pref.css")).toContain("overflow-anchor: none");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("blurs a focused search on chip click and restores the previous scroll", () => {
    const frames: FrameRequestCallback[] = [];
    const search = {
      nodeName: "INPUT",
      hasAttribute: (name: string) => name === "data-food-search",
      blur: vi.fn(),
      focus: vi.fn(),
      parentElement: null as HTMLElement | null,
    };
    const editor = {
      contains: (node: unknown) => node === search,
    };
    const chip = {
      closest: (selector: string) => (selector === ".food-pref-editor" ? editor : null),
    };
    let scrollY = 640;
    const scrollTo = vi.fn((x: number, y: number) => {
      scrollY = y;
      void x;
    });

    vi.stubGlobal("document", { activeElement: search, querySelector: () => editor });
    vi.stubGlobal("window", {
      scrollX: 0,
      get scrollY() {
        return scrollY;
      },
      scrollTo,
    });
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      frames.push(cb);
      return frames.length;
    });
    vi.stubGlobal("getComputedStyle", () => ({ overflow: "visible", overflowX: "visible", overflowY: "visible" }));

    prepareFoodChipTap(chip as unknown as { closest: (selector: string) => ParentNode | null });

    expect(search.blur).toHaveBeenCalledTimes(1);
    expect(search.focus).not.toHaveBeenCalled();
    expect(frames).toHaveLength(1);

    scrollY = 120;
    frames[0]?.(0);
    expect(scrollTo).toHaveBeenCalledWith(0, 640);
    expect(scrollY).toBe(640);
    expect(search.focus).not.toHaveBeenCalled();
  });

  it("leaves a chip click unchanged when search is not focused", () => {
    const search = {
      nodeName: "INPUT",
      hasAttribute: (name: string) => name === "data-food-search",
      blur: vi.fn(),
      focus: vi.fn(),
    };
    const editor = { contains: () => false };
    const chip = { closest: () => editor };
    const scrollTo = vi.fn();
    const raf = vi.fn();

    vi.stubGlobal("document", { activeElement: { nodeName: "BUTTON", hasAttribute: () => false }, querySelector: () => editor });
    vi.stubGlobal("window", { scrollX: 0, scrollY: 480, scrollTo });
    vi.stubGlobal("requestAnimationFrame", raf);

    prepareFoodChipTap(chip as unknown as { closest: (selector: string) => ParentNode | null });

    expect(search.blur).not.toHaveBeenCalled();
    expect(search.focus).not.toHaveBeenCalled();
    expect(raf).not.toHaveBeenCalled();
    expect(scrollTo).not.toHaveBeenCalled();
  });
});

describe("settings food preference autosave", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("debounces writes and flushes a pending save immediately", () => {
    vi.useFakeTimers();
    const save = vi.fn();
    const autosave = createFoodPrefAutosave(save);
    autosave.schedule({ likes: ["Chicken"], dislikes: [] });
    autosave.schedule({ likes: ["Chicken", "Rice"], dislikes: ["Tofu"] });
    expect(save).not.toHaveBeenCalled();
    vi.advanceTimersByTime(FOOD_PREF_AUTOSAVE_MS - 1);
    expect(save).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ likes: ["Chicken", "Rice"], dislikes: ["Tofu"] });

    autosave.schedule({ likes: ["Salmon"], dislikes: [] });
    autosave.flush();
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith({ likes: ["Salmon"], dislikes: [] });
    vi.advanceTimersByTime(FOOD_PREF_AUTOSAVE_MS);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("writes picks to localStorage immediately and restores them after a reload", () => {
    const memory = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => memory.get(key) ?? null,
        setItem: (key: string, value: string) => { memory.set(key, value); },
        removeItem: (key: string) => { memory.delete(key); },
      },
      addEventListener: () => {},
      removeEventListener: () => {},
    });

    const beforeTap = { ...emptyState(), access: "paid" as const, foodLikes: [] as string[], foodDislikes: [] as string[] };
    localStorageAdapter.save({ state: beforeTap, sync: { user: "user-1", rev: 3, saved: { foodLikes: [], foodDislikes: [] } } });

    // A tap writes the device copy immediately. The debounced server save has not run yet.
    const afterTap = { ...beforeTap, foodLikes: ["Chicken"], foodDislikes: ["Tofu"] };
    localStorageAdapter.save({ state: afterTap, sync: { user: "user-1", rev: 3, saved: { foodLikes: [], foodDislikes: [] } } });

    const reloaded = localStorageAdapter.load();
    expect(reloaded?.state.foodLikes).toEqual(["Chicken"]);
    expect(reloaded?.state.foodDislikes).toEqual(["Tofu"]);
    expect(memory.get(STORAGE_KEY)).toContain("Chicken");
    vi.unstubAllGlobals();
  });

  it("writes the device copy on tap and flushes sync with keepalive on hide", () => {
    const store = read("lib/store.tsx");
    const editor = read("components/food/FoodPrefEditor.tsx");
    const saveFoodPrefs = store.slice(store.indexOf("saveFoodPrefs:"), store.indexOf("updatePlanSettings:"));
    const planRun = store.slice(store.indexOf("runFoodPrefPlanRef.current = async"), store.indexOf("return useMemo"));
    expect(editor).toContain("onLocalWriteRef.current?.(next)");
    expect(editor.indexOf("onLocalWriteRef.current?.(next)")).toBeLessThan(editor.indexOf("autosave.current.schedule(next)"));
    expect(saveFoodPrefs.indexOf("foodLikes: nextLikes")).toBeGreaterThan(-1);
    expect(planRun.indexOf("foodLikes: nextLikes")).toBeLessThan(planRun.indexOf("fetchPlan"));
    expect(store).toContain("writeFoodPrefs:");
    expect(store).toContain("flushFoodPrefPlan");
    expect(store).toContain('window.addEventListener("pagehide", onPageHide)');
    expect(store).toContain("syncNow(true, { keepalive: true })");
  });

  it("sends the last changes with keepalive, and says how long a busy server wants to wait", async () => {
    const ask = vi.fn(async (_path: string, _init: RequestInit) => new Response("{}", { status: 429, headers: { "Retry-After": "7" } }));
    vi.stubGlobal("fetch", ask);
    expect(await postSync("user-1", 3, { foodLikes: ["Chicken"] }, { keepalive: true })).toEqual({ later: true, status: 429, retryAfter: "7" });
    await postSync("user-1", 3, {});
    // A plan takes too long for keepalive, so it never asks for it.
    await fetchPlan(createDemoState("2027-01-07").profile!, []);
    vi.unstubAllGlobals();
    expect(ask.mock.calls.map(([to, init]) => [to, !!init.keepalive])).toEqual([["/api/sync", true], ["/api/sync", false], ["/api/plan", false]]);
  });

  it("backs off on 429 using Retry-After or 2s then 4s up to 30s", () => {
    expect(parseRetryAfterMs("7")).toBe(7000);
    expect(rateLimitRetryMs(0)).toBe(2000);
    expect(rateLimitRetryMs(1)).toBe(4000);
    expect(rateLimitRetryMs(2)).toBe(8000);
    expect(rateLimitRetryMs(8)).toBe(30_000);
    expect(read("lib/store.tsx")).toContain("syncAgain.current = true");
    expect(read("lib/store.tsx")).toContain("rateLimitRetryMs");
  });

  it("holds 14 rapid taps until leave, then makes 1 plan request", async () => {
    const rebuildPlan = vi.fn(async () => null);
    const plan = createFoodPrefPlanRegen(rebuildPlan);
    for (let i = 0; i < 14; i++) {
      plan.schedule({ likes: [`Food ${i}`], dislikes: [] });
    }
    expect(rebuildPlan).not.toHaveBeenCalled();
    expect(plan.pending).toBe(true);
    await plan.flush();
    expect(rebuildPlan).toHaveBeenCalledTimes(1);
    expect(rebuildPlan).toHaveBeenCalledWith({ likes: ["Food 13"], dislikes: [] });
  });

  it("allows a second plan request when a tap lands mid-flight", async () => {
    let release: (() => void) | undefined;
    const rebuildPlan = vi.fn(() => new Promise<null>((resolve) => {
      release = () => resolve(null);
    }));
    const plan = createFoodPrefPlanRegen(rebuildPlan);
    plan.schedule({ likes: ["Chicken"], dislikes: [] });
    const first = plan.flush();
    await Promise.resolve();
    expect(rebuildPlan).toHaveBeenCalledTimes(1);
    plan.schedule({ likes: ["Chicken", "Rice"], dislikes: [] });
    plan.schedule({ likes: ["Chicken", "Rice", "Tofu"], dislikes: [] });
    release?.();
    await Promise.resolve();
    await Promise.resolve();
    expect(rebuildPlan).toHaveBeenCalledTimes(2);
    expect(rebuildPlan).toHaveBeenLastCalledWith({ likes: ["Chicken", "Rice", "Tofu"], dislikes: [] });
    release?.();
    await first;
  });

  it("makes 0 plan requests while Settings taps are 2s apart, then exactly 1 on leave", async () => {
    vi.useFakeTimers();
    const rebuildPlan = vi.fn(async () => null);
    const plan = createFoodPrefPlanRegen(rebuildPlan);
    const likes: string[] = [];
    for (const food of ["Chicken", "Rice", "Tofu", "Salmon"]) {
      likes.push(food);
      plan.schedule({ likes: [...likes], dislikes: [] });
      await vi.advanceTimersByTimeAsync(2000);
      await Promise.resolve();
      expect(rebuildPlan).not.toHaveBeenCalled();
    }
    expect(plan.pending).toBe(true);
    await plan.flush();
    expect(rebuildPlan).toHaveBeenCalledTimes(1);
    expect(rebuildPlan).toHaveBeenCalledWith({ likes: ["Chicken", "Rice", "Tofu", "Salmon"], dislikes: [] });
    vi.useRealTimers();
  });

  it("keeps the plan request count at 1 after leave and a later reload", async () => {
    const memory = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => { memory.set(key, value); },
      removeItem: (key: string) => { memory.delete(key); },
    });
    const rebuildPlan = vi.fn(async () => null);
    const plan = createFoodPrefPlanRegen(rebuildPlan, () => "user-a");
    plan.schedule({ likes: ["Chicken"], dislikes: [] });
    plan.schedule({ likes: ["Chicken", "Rice"], dislikes: [] });
    expect(rebuildPlan).not.toHaveBeenCalled();
    await plan.flush();
    expect(rebuildPlan).toHaveBeenCalledTimes(1);
    expect(readFoodPrefPlanPending()).toBeNull();

    const reloaded = createFoodPrefPlanRegen(rebuildPlan, () => "user-a");
    const resume = createFoodPrefPlanResume(reloaded, () => "user-a");
    await resume();
    expect(rebuildPlan).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("makes exactly 1 plan request when the app hides and becomes visible mid-edit", async () => {
    const memory = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => { memory.set(key, value); },
      removeItem: (key: string) => { memory.delete(key); },
    });
    const rebuildPlan = vi.fn(async () => null);
    const plan = createFoodPrefPlanRegen(rebuildPlan, () => "user-a");
    const resume = createFoodPrefPlanResume(plan, () => "user-a");
    plan.schedule({ likes: ["Chicken"], dislikes: ["Tofu"] });
    plan.schedule({ likes: ["Chicken", "Rice"], dislikes: ["Tofu"] });
    plan.pause();
    expect(rebuildPlan).not.toHaveBeenCalled();
    expect(readFoodPrefPlanPending("user-a")).toEqual({ likes: ["Chicken", "Rice"], dislikes: ["Tofu"] });
    await resume();
    expect(rebuildPlan).toHaveBeenCalledTimes(1);
    expect(rebuildPlan).toHaveBeenCalledWith({ likes: ["Chicken", "Rice"], dislikes: ["Tofu"] });
    await resume();
    await plan.flush();
    expect(rebuildPlan).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("does not fetch a pref plan regen on hide, and still flushes on in-app leave", async () => {
    const rebuildPlan = vi.fn(async () => null);
    const plan = createFoodPrefPlanRegen(rebuildPlan);
    plan.schedule({ likes: ["Salmon"], dislikes: ["Tofu"] });
    expect(rebuildPlan).not.toHaveBeenCalled();
    plan.pause();
    await Promise.resolve();
    expect(rebuildPlan).not.toHaveBeenCalled();
    expect(plan.pending).toBe(true);
    await plan.flush();
    expect(rebuildPlan).toHaveBeenCalledTimes(1);
    expect(rebuildPlan).toHaveBeenCalledWith({ likes: ["Salmon"], dislikes: ["Tofu"] });
    expect(read("components/food/FoodPrefEditor.tsx")).toContain("onPausePlanRef.current?.()");
    expect(read("components/food/FoodPrefEditor.tsx")).toContain("flushForLeave");
    expect(read("lib/store.tsx")).toContain("foodPrefPlanRef.current?.pause()");
    expect(read("lib/store.tsx")).toContain("syncNow(true, { keepalive: true })");
    expect(read("lib/store.tsx")).not.toContain("foodPrefPlanKeepalive");
    expect(read("components/onboarding/Onboarding.tsx")).not.toContain("autoSave");
    expect(read("components/onboarding/FinishSetup.tsx")).not.toContain("autoSave");
  });

  it("keeps picks across a reload 150ms after a tap", () => {
    const memory = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => memory.get(key) ?? null,
        setItem: (key: string, value: string) => { memory.set(key, value); },
        removeItem: (key: string) => { memory.delete(key); },
      },
      addEventListener: () => {},
      removeEventListener: () => {},
    });
    vi.useFakeTimers();
    const beforeTap = { ...emptyState(), access: "paid" as const, foodLikes: [] as string[], foodDislikes: [] as string[] };
    localStorageAdapter.save({ state: beforeTap, sync: { user: "user-1", rev: 3, saved: { foodLikes: [], foodDislikes: [] } } });
    const afterTap = { ...beforeTap, foodLikes: ["Chicken"], foodDislikes: [] as string[] };
    localStorageAdapter.save({ state: afterTap, sync: { user: "user-1", rev: 3, saved: { foodLikes: [], foodDislikes: [] } } });
    vi.advanceTimersByTime(150);
    const reloaded = localStorageAdapter.load();
    expect(reloaded?.state.foodLikes).toEqual(["Chicken"]);
    const plan = createFoodPrefPlanRegen(async () => null);
    plan.schedule({ likes: ["Chicken"], dislikes: [] });
    expect(plan.pending).toBe(true);
    expect(plan.busy).toBe(false);
  });

  it("keeps picks and does not retry when pref plan regen hits the monthly limit", async () => {
    const picks = { likes: ["Chicken"], dislikes: ["Tofu"] };
    const plan = createFoodPrefPlanRegen(async () => "limit");
    plan.schedule(picks);
    const failure = await plan.flush();
    expect(failure).toBe("limit");
    expect(shouldRetryFoodPrefPlan(failure)).toBe(false);
    expect(picks).toEqual({ likes: ["Chicken"], dislikes: ["Tofu"] });
    expect(read("app/settings/page.tsx")).toContain("if (failure) return;");
    expect(read("app/settings/page.tsx")).not.toMatch(/savePrefs[\s\S]*failureText\(failure\)/);
  });

  it("retries a 429 pref regen once with backoff", async () => {
    vi.useFakeTimers();
    const rebuildPlan = vi.fn()
      .mockResolvedValueOnce("offline")
      .mockResolvedValueOnce(null);
    const plan = createFoodPrefPlanRegen(async (next) => {
      const failure = await rebuildPlan(next);
      if (shouldRetryFoodPrefPlan(failure)) {
        setTimeout(() => {
          plan.schedule(next);
          void plan.flush();
        }, rateLimitRetryMs(0));
      }
      return failure;
    });
    plan.schedule({ likes: ["Rice"], dislikes: [] });
    await plan.flush();
    expect(rebuildPlan).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(rateLimitRetryMs(0));
    await plan.wait();
    expect(rebuildPlan).toHaveBeenCalledTimes(2);
    expect(read("lib/store.tsx")).toContain("shouldRetryFoodPrefPlan(made)");
    expect(read("lib/store.tsx")).toContain("rateLimitRetryMs(rateLimitRetries.current)");
  });

  it("writes a pending pref regen marker on schedule and clears it only after 200 or limit", async () => {
    const memory = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => { memory.set(key, value); },
      removeItem: (key: string) => { memory.delete(key); },
    });
    markFoodPrefPlanPending({ likes: ["Chicken"], dislikes: ["Tofu"] }, "user-a");
    expect(readFoodPrefPlanPending("user-a")).toEqual({ likes: ["Chicken"], dislikes: ["Tofu"] });
    expect(memory.get(FOOD_PREF_PLAN_PENDING_KEY)).toContain("Chicken");
    expect(memory.get(FOOD_PREF_PLAN_PENDING_KEY)).toContain("user-a");
    expect(shouldClearFoodPrefPlanMarker(null)).toBe(true);
    expect(shouldClearFoodPrefPlanMarker("limit")).toBe(true);
    expect(shouldClearFoodPrefPlanMarker("offline")).toBe(false);
    expect(shouldClearFoodPrefPlanMarker("unpaid")).toBe(false);

    const okPlan = createFoodPrefPlanRegen(async () => null, () => "user-a");
    okPlan.schedule({ likes: ["Rice"], dislikes: [] });
    expect(readFoodPrefPlanPending("user-a")).toEqual({ likes: ["Rice"], dislikes: [] });
    await okPlan.flush();
    expect(readFoodPrefPlanPending()).toBeNull();

    const limitPlan = createFoodPrefPlanRegen(async () => "limit", () => "user-a");
    limitPlan.schedule({ likes: ["Salmon"], dislikes: [] });
    await limitPlan.flush();
    expect(readFoodPrefPlanPending()).toBeNull();

    const offlinePlan = createFoodPrefPlanRegen(async () => "offline", () => "user-a");
    offlinePlan.schedule({ likes: ["Tofu"], dislikes: ["Dairy"] });
    await offlinePlan.flush();
    expect(readFoodPrefPlanPending("user-a")).toEqual({ likes: ["Tofu"], dislikes: ["Dairy"] });
    clearFoodPrefPlanPending();
    vi.unstubAllGlobals();
  });

  it("resumes a pending pref regen once when load and visible race", async () => {
    const memory = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => { memory.set(key, value); },
      removeItem: (key: string) => { memory.delete(key); },
    });
    let release: (() => void) | undefined;
    const rebuildPlan = vi.fn(() => new Promise<null>((resolve) => {
      release = () => resolve(null);
    }));
    const plan = createFoodPrefPlanRegen(rebuildPlan, () => "user-a");
    const resume = createFoodPrefPlanResume(plan, () => "user-a");
    markFoodPrefPlanPending({ likes: ["Chicken"], dislikes: [] }, "user-a");
    const loadResume = resume();
    const visibleResume = resume();
    await Promise.resolve();
    expect(rebuildPlan).toHaveBeenCalledTimes(1);
    release?.();
    await Promise.all([loadResume, visibleResume]);
    expect(rebuildPlan).toHaveBeenCalledTimes(1);
    expect(readFoodPrefPlanPending()).toBeNull();
    vi.unstubAllGlobals();
  });

  it("clears the pending marker after 200 and keeps it after 429/offline", async () => {
    const memory = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => { memory.set(key, value); },
      removeItem: (key: string) => { memory.delete(key); },
    });
    const okPlan = createFoodPrefPlanRegen(async () => null, () => "user-a");
    okPlan.schedule({ likes: ["Rice"], dislikes: [] });
    await okPlan.flush();
    expect(readFoodPrefPlanPending()).toBeNull();

    const offlinePlan = createFoodPrefPlanRegen(async () => "offline", () => "user-a");
    offlinePlan.schedule({ likes: ["Tofu"], dislikes: ["Dairy"] });
    await offlinePlan.flush();
    expect(readFoodPrefPlanPending("user-a")).toEqual({ likes: ["Tofu"], dislikes: ["Dairy"] });
    clearFoodPrefPlanPending();
    expect(read("lib/store.tsx")).toContain("resumeFoodPrefPlan");
    expect(read("components/food/FoodPrefEditor.tsx")).toContain("onResumePlanRef.current?.()");
    vi.unstubAllGlobals();
  });

  it("ignores and clears a pending marker owned by a different account", async () => {
    const memory = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => { memory.set(key, value); },
      removeItem: (key: string) => { memory.delete(key); },
    });
    const rebuildPlan = vi.fn(async () => null);
    const plan = createFoodPrefPlanRegen(rebuildPlan, () => "user-b");
    const resume = createFoodPrefPlanResume(plan, () => "user-b");
    markFoodPrefPlanPending({ likes: ["Chicken"], dislikes: ["Tofu"] }, "user-a");
    await resume();
    expect(rebuildPlan).not.toHaveBeenCalled();
    expect(readFoodPrefPlanMarker()).toBeNull();
    expect(plan.pending).toBe(false);

    memory.set(FOOD_PREF_PLAN_PENDING_KEY, JSON.stringify({ likes: ["Rice"], dislikes: [] }));
    expect(readFoodPrefPlanMarker()).toBeNull();
    expect(memory.get(FOOD_PREF_PLAN_PENDING_KEY)).toBeUndefined();
    vi.unstubAllGlobals();
  });

  it("clears the pending marker when local account data is wiped", () => {
    const memory = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => memory.get(key) ?? null,
        setItem: (key: string, value: string) => { memory.set(key, value); },
        removeItem: (key: string) => { memory.delete(key); },
      },
      addEventListener: () => {},
      removeEventListener: () => {},
    });
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => { memory.set(key, value); },
      removeItem: (key: string) => { memory.delete(key); },
    });
    markFoodPrefPlanPending({ likes: ["Chicken"], dislikes: [] }, "user-a");
    localStorageAdapter.save({
      state: { ...emptyState(), access: "paid" as const, foodLikes: ["Chicken"], foodDislikes: [] },
      sync: { user: "user-a", rev: 1, saved: {} },
    });
    localStorageAdapter.clear();
    expect(memory.get(STORAGE_KEY)).toBeUndefined();
    expect(readFoodPrefPlanMarker()).toBeNull();
    expect(read("lib/store.tsx")).toContain("foodPrefPlanRef.current?.cancel()");
    const watch = read("lib/store.tsx");
    const watchBranch = watch.slice(watch.indexOf("other?.sync?.user !== mark.current.user"), watch.indexOf("window.location.reload()"));
    expect(watchBranch).toContain("foodPrefPlanRef.current?.cancel()");
    expect(watchBranch).not.toContain("storage.clear()");
    vi.unstubAllGlobals();
  });

  it("keeps the pending marker when the account is not known yet, then fetches once the owner matches", async () => {
    const memory = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => { memory.set(key, value); },
      removeItem: (key: string) => { memory.delete(key); },
    });
    let owner: string | null = null;
    const rebuildPlan = vi.fn(async () => null);
    const plan = createFoodPrefPlanRegen(rebuildPlan, () => owner);
    const resume = createFoodPrefPlanResume(plan, () => owner);
    markFoodPrefPlanPending({ likes: ["Chicken"], dislikes: [] }, "user-a");
    await resume();
    expect(rebuildPlan).not.toHaveBeenCalled();
    expect(readFoodPrefPlanMarker()).toEqual({ owner: "user-a", likes: ["Chicken"], dislikes: [] });
    expect(plan.pending).toBe(false);

    owner = "user-a";
    await resume();
    expect(rebuildPlan).toHaveBeenCalledTimes(1);
    expect(rebuildPlan).toHaveBeenCalledWith({ likes: ["Chicken"], dislikes: [] });
    expect(readFoodPrefPlanMarker()).toBeNull();
    vi.unstubAllGlobals();
  });
});

describe("the list of foods the meals use", () => {
  /** The slow way: every food is asked of every meal, and worked out again each time. */
  const words = () => [...CURATED_FOOD_STAPLES, ...MEALS.flatMap((meal) => [...meal.tags, ...meal.ingredients.map((i) => i.name)]), ...MEALS.map((meal) => meal.name)];
  const bySlowRule = () => {
    const first = new Map<string, string>();
    for (const word of words().reverse()) {
      const key = word && word.length <= 64 ? normalizeFoodTerm(word) : "";
      if (key && !first.has(key)) first.set(key, word);
    }
    return [...first.values()].reverse().filter((food) => MEALS.some((meal) => mealMatchesNormalizedTerm(meal, food)));
  };

  it("is the same list in the same order, for every food and every meal in the library", () => {
    const slow = bySlowRule();
    expect(slow.length).toBeGreaterThan(300);
    expect(foodPrefCatalog()).toEqual(slow);
    for (const word of new Set(words())) expect(canonicalFoodTerm(word), word).toBe(canonicalFoodTerm(word, slow));
  });

  it("works each word out once, not once per meal, so the first tap on a food is quick", () => {
    setLibrary(bundledLibrary());
    MEALS.forEach(normalizedMealSearchText);
    const normalize = vi.spyOn(String.prototype, "normalize");
    foodPrefCatalog();
    const calls = normalize.mock.calls.length;
    normalize.mockRestore();
    expect(calls).toBeGreaterThan(0);
    expect(calls).toBeLessThanOrEqual(words().length);
  });
});

describe("food picker catalog", () => {
  it("matches every picker food to at least one meal or ingredient in the database", () => {
    for (const field of ["likes", "dislikes"] as const) {
      const foods = foodPickerFoods(field);
      expect(foods.length).toBeGreaterThan(20);
      for (const food of foods) {
        const inMeal = MEALS.some((meal) => mealMatchesLike(meal, food.saveAs) || mealMatchesDislike(meal, food.saveAs) || mealMatchesNormalizedTerm(meal, food.label) || mealMatchesNormalizedTerm(meal, food.saveAs));
        expect(inMeal, `${food.label} (${food.saveAs})`).toBe(true);
      }
    }
  });

  it("offers only foods to avoid that leave out a meal, and only likes that favor one", () => {
    for (const food of foodPickerFoods("dislikes")) expect(MEALS.some((meal) => mealMatchesDislike(meal, food.saveAs)), food.label).toBe(true);
    for (const food of foodPickerFoods("likes")) expect(MEALS.some((meal) => mealMatchesLike(meal, food.saveAs)), food.label).toBe(true);
    const labels = (field: "likes" | "dislikes") => foodPickerFoods(field).map((food) => food.label);
    expect(labels("dislikes").slice(0, 7)).toEqual(["Gluten", "Dairy", "Nuts", "Fish & Seafood", "Pork", "Mushrooms", "Eggs"]);
    expect(labels("likes")).not.toContain("Gluten");
    expect(labels("dislikes")).not.toContain("Bowls & Tacos");
    expect(new Set(foodPickerFoods("dislikes").map((food) => food.id)).size).toBe(labels("dislikes").length);
  });

  it("opens with ten chips and everything already chosen", () => {
    expect(openingFoods("dislikes", [], false)).toHaveLength(COMMON_FOODS);
    expect(openingFoods("dislikes", ["Celery", "pork"], false).map((food) => food.label).slice(COMMON_FOODS)).toEqual(["Celery"]);
    expect(openingFoods("likes", [], true)).toEqual(foodPickerFoods("likes"));
    // A "Gluten" that was once saved as a favorite by mistake stays on screen, so it can be taken off.
    expect(extraSavedFoods(["gluten"], "likes").map((food) => food.label)).toEqual(["Gluten"]);
  });

  it("puts foods to avoid before likes", () => {
    const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(FoodPrefEditor, { dislikes: ["pork"], likes: [], onChange() {}, collapsible: true, defaultOpen: true })));
    expect(html.indexOf(">Foods to avoid<")).toBeGreaterThan(-1);
    expect(html.indexOf(">Foods to avoid<")).toBeLessThan(html.indexOf(">Likes<"));
    expect(html.match(/class="food-chip"/g)).toHaveLength(2 * COMMON_FOODS);
    expect(html.match(/Show all/g)).toHaveLength(2);
    expect(html.match(/food-chip-icon/g)).toHaveLength(1);
  });
});

describe("settings plan recalculation", () => {
  it("uses the 0.85 g/lb protein floor and a custom daily step target", () => {
    const targets = calcTargets({
      sex: "female",
      age: 35,
      heightCm: 165,
      startWeightKg: lbToKg(170),
      goalWeightKg: lbToKg(160),
      activityLevel: "light",
      pace: "steady",
      dailyStepTarget: 9000,
    });
    expect(targets.proteinFloorG).toBe(135);
    expect(targets.stepTarget).toBe(9000);
  });
});
