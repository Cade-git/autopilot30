"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { fetchDemo, fetchPaid, fetchPlan } from "./api";
import type { Failure } from "./api";
import { decide, getCheckIn, targetsOn } from "./checkin";
import { todayKey } from "./dates";
import { isDemo } from "./demo";
import { checkKey } from "./groceries";
import { findSwap, getMeal, recentMealIds, targetSlot } from "./plan";
import { missedDays } from "./progress";
import { emptyState } from "./state";
import { localStorageAdapter } from "./storage/localStorageAdapter";
import type { AppState, DailyLog, Meal, MealSlot, PlannedMeal, UserProfile } from "./types";

/** Swap this one line to change where data is stored. */
const storage = localStorageAdapter;

export type QuizAnswers = Omit<UserProfile, "id" | "startDate" | "createdAt">;

function patchMeal(s: AppState, date: string, slot: MealSlot, patch: Partial<PlannedMeal>): AppState {
  return {
    ...s,
    plan: s.plan.map((d) =>
      d.date !== date ? d : { ...d, meals: d.meals.map((m) => (m.slot === slot ? { ...m, ...patch } : m)) },
    ),
  };
}

function patchLog(s: AppState, date: string, patch: Partial<DailyLog>): AppState {
  const prev = s.logs[date] ?? { date, stepsDone: false };
  return { ...s, logs: { ...s.logs, [date]: { ...prev, ...patch } } };
}

function useAppStore() {
  const [state, setState] = useState<AppState | null>(null);
  const [today, setToday] = useState("");
  /** Whether the server has been asked about access (or could not be reached). */
  const [checked, setChecked] = useState(false);
  const ref = useRef<AppState>(emptyState());
  /** Meals already offered per "date|slot", so repeated swaps cycle through options. */
  const offered = useRef(new Map<string, Set<string>>());

  useEffect(() => {
    ref.current = storage.load() ?? emptyState();
    setState(ref.current);
    void fetchPaid().then((paid) => {
      // Offline: keep what the last check said.
      if (paid !== null) {
        const s = (paid && isDemo(ref.current) && storage.takeBack()) || ref.current;
        const access = paid ? "paid" : isDemo(s) ? "demo" : "none";
        if (s !== ref.current || s.access !== access) {
          ref.current = { ...s, access };
          storage.save(ref.current);
          setState(ref.current);
        }
      }
      setChecked(true);
    });

    // An installed PWA can stay open overnight: re-read the date when it wakes.
    const refreshDate = () => setToday(todayKey());
    refreshDate();
    const timer = window.setInterval(refreshDate, 60_000);
    document.addEventListener("visibilitychange", refreshDate);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshDate);
    };
  }, []);

  const update = useCallback((fn: (s: AppState) => AppState) => {
    ref.current = fn(ref.current);
    storage.save(ref.current);
    setState(ref.current);
  }, []);

  const actions = useMemo(
    () => ({
      /** Opens the sample user. Returns false when it could not be loaded. */
      startDemo: async (): Promise<boolean> => {
        const s = ref.current;
        if (s.profile && s.access !== "none") return true;
        const demo = await fetchDemo(todayKey(), 7);
        if (!demo) return false;
        if (s.profile) storage.setAside();
        update(() => ({ ...demo, access: s.access === "paid" ? "paid" : "demo" }));
        return true;
      },

      /** day 16: the sample user's weight has stopped moving. */
      reloadDemo: async (day: 7 | 16 = 7): Promise<boolean> => {
        if (!isDemo(ref.current)) return false;
        const demo = await fetchDemo(todayKey(), day);
        if (!demo) return false;
        offered.current.clear();
        update((s) => ({ ...demo, access: s.access }));
        return true;
      },

      /** Records the answer to the current check-in. An approved change starts tomorrow. */
      answerCheckIn: (approved: boolean) =>
        update((s) => {
          if (!s.profile || !s.targets) return s;
          const checkIn = getCheckIn({ ...s, profile: s.profile, targets: s.targets }, todayKey());
          return checkIn ? { ...s, adjustments: [...s.adjustments, decide(checkIn, approved, todayKey())] } : s;
        }),

      /**
       * edit = true keeps the start date, logs, and everything before today.
       * Otherwise a new 30 days starts now (and sample demo logs are dropped).
       */
      completeQuiz: async (answers: QuizAnswers, edit: boolean): Promise<Failure | null> => {
        const now = todayKey();
        const keep = edit && !isDemo(ref.current) ? ref.current.profile : null;
        const profile: UserProfile = {
          ...answers,
          id: keep?.id ?? `user-${Date.now()}`,
          startDate: keep?.startDate ?? now,
          createdAt: keep?.createdAt ?? new Date().toISOString(),
        };
        const made = await fetchPlan(profile);
        if (typeof made === "string") return made;
        offered.current.clear();
        update((s) => ({
          ...s,
          access: "paid",
          profile,
          targets: made.targets,
          plan: keep ? made.plan.map((d, i) => (d.date < now ? s.plan[i] : d)) : made.plan,
          logs: isDemo(s) ? {} : s.logs,
          groceryChecks: {},
          // Approved changes still hold unless the new answers lead to a new target.
          adjustments: keep && s.targets?.calorieTarget === made.targets.calorieTarget ? s.adjustments : [],
        }));
        return null;
      },

      startNewThirtyDays: async (): Promise<Failure | null> => {
        const s = ref.current;
        if (!s.profile || !s.targets) return "offline";
        const profile = { ...s.profile, startDate: todayKey() };
        const made = await fetchPlan(profile);
        if (typeof made === "string") return made;
        offered.current.clear();
        // Whatever was working at the end of the last 30 days is the new starting point.
        const targets = targetsOn({ targets: s.targets, adjustments: s.adjustments }, todayKey());
        update((cur) => ({ ...cur, profile, targets, plan: made.plan, groceryChecks: {}, adjustments: [] }));
        return null;
      },

      toggleEaten: (date: string, slot: MealSlot) =>
        update((s) => {
          const meal = s.plan.find((d) => d.date === date)?.meals.find((m) => m.slot === slot);
          return meal ? patchMeal(s, date, slot, { eaten: !meal.eaten }) : s;
        }),

      /** Returns the new meal, or null when nothing is close enough. */
      swapMeal: (date: string, slot: MealSlot): Meal | null => {
        const s = ref.current;
        const day = s.plan.find((d) => d.date === date);
        const planned = day?.meals.find((m) => m.slot === slot);
        if (!s.profile || !day || !planned) return null;

        const key = `${date}|${slot}`;
        const seen = offered.current.get(key) ?? new Set<string>();
        seen.add(planned.mealId);
        const next = findSwap(day, slot, s.profile, undefined, {
          recentMealIds: recentMealIds(s.plan, day.dayNumber),
          offeredMealIds: seen,
        });
        if (!next) return null;
        // An already-seen pick means the cycle restarted.
        offered.current.set(key, seen.has(next.id) ? new Set([planned.mealId, next.id]) : seen.add(next.id));
        update((st) => patchMeal(st, date, slot, { mealId: next.id, swapCount: planned.swapCount + 1 }));
        return next;
      },

      /** Puts a library meal on the given day. Returns the slot, or null if it is already there. */
      placeMeal: (date: string, mealId: string): MealSlot | null => {
        const day = ref.current.plan.find((d) => d.date === date);
        if (!day || day.meals.some((m) => m.mealId === mealId && !m.fastFoodOrderId)) return null;
        const slot = targetSlot(day, getMeal(mealId));
        const swapCount = (day.meals.find((m) => m.slot === slot)?.swapCount ?? 0) + 1;
        update((s) => patchMeal(s, date, slot, { mealId, swapCount, fastFoodOrderId: undefined }));
        return slot;
      },

      setFastFood: (date: string, slot: MealSlot, orderId: string | undefined) =>
        update((s) => patchMeal(s, date, slot, { fastFoodOrderId: orderId })),

      setSteps: (date: string, steps: number | undefined) =>
        update((s) => {
          const target = s.targets ? targetsOn({ targets: s.targets, adjustments: s.adjustments }, date).stepTarget : Infinity;
          const prev = s.logs[date];
          // Editing the number must not undo a manual "Mark steps done".
          const markedByHand = !!prev?.stepsDone && (prev.steps ?? 0) < target;
          return patchLog(s, date, { steps, stepsDone: markedByHand || (steps ?? 0) >= target });
        }),

      toggleStepsDone: (date: string) =>
        update((s) => patchLog(s, date, { stepsDone: !s.logs[date]?.stepsDone })),

      setWeight: (date: string, weightKg: number) => update((s) => patchLog(s, date, { weightKg })),

      forgiveMissedDays: () =>
        update((s) =>
          missedDays(s.plan, s.logs, todayKey()).reduce((acc, d) => patchLog(acc, d.date, { forgiven: true }), s),
        ),

      toggleGrocery: (weekIndex: number, itemKey: string) =>
        update((s) => {
          const key = checkKey(weekIndex, itemKey);
          return { ...s, groceryChecks: { ...s.groceryChecks, [key]: !s.groceryChecks[key] } };
        }),

      clearGroceryWeek: (weekIndex: number) =>
        update((s) => ({
          ...s,
          groceryChecks: Object.fromEntries(
            Object.entries(s.groceryChecks).filter(([k]) => !k.startsWith(`${weekIndex}:`)),
          ),
        })),

      updateSettings: (patch: Partial<AppState["settings"]>) =>
        update((s) => ({ ...s, settings: { ...s.settings, ...patch } })),
    }),
    [update],
  );

  return useMemo(() => ({ state, today, checked, ...actions }), [state, today, checked, actions]);
}

type AppStore = ReturnType<typeof useAppStore>;
const AppContext = createContext<AppStore | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  return <AppContext.Provider value={useAppStore()}>{children}</AppContext.Provider>;
}

/** `state` is null until saved data has loaded. */
export function useApp(): AppStore {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
