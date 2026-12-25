"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { calcTargets } from "./calc";
import { decide, getCheckIn, targetsOn } from "./checkin";
import { todayKey } from "./dates";
import { createDemoState, createStalledDemoState, DEMO_PROFILE_ID } from "./demoSeed";
import { checkKey } from "./groceries";
import { findSwap, generatePlan, getMeal, recentMealIds, targetSlot } from "./plan";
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
  const ref = useRef<AppState>(emptyState());
  /** Meals already offered per "date|slot", so repeated swaps cycle through options. */
  const offered = useRef(new Map<string, Set<string>>());

  useEffect(() => {
    ref.current = storage.load() ?? emptyState();
    setState(ref.current);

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
      setAccess: (access: AppState["access"]) => update((s) => ({ ...s, access })),

      /** Keeps an existing profile; seeds the sample user only when there is none. */
      startDemo: () =>
        update((s) =>
          s.profile
            ? { ...s, access: s.access === "paid" ? "paid" : "demo" }
            : createDemoState(todayKey()),
        ),

      resetDemo: () => {
        offered.current.clear();
        update(() => createDemoState(todayKey()));
      },

      /** Sample user on Day 16 whose weight has stopped moving. */
      previewCheckIn: () => {
        offered.current.clear();
        update(() => createStalledDemoState(todayKey()));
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
      completeQuiz: (answers: QuizAnswers, edit: boolean) => {
        offered.current.clear();
        update((s) => {
          const now = todayKey();
          const keep = edit ? s.profile : null;
          const profile: UserProfile = {
            ...answers,
            id: keep?.id ?? `user-${Date.now()}`,
            startDate: keep?.startDate ?? now,
            createdAt: keep?.createdAt ?? new Date().toISOString(),
          };
          const targets = calcTargets(profile);
          const fresh = generatePlan(profile);
          return {
            ...s,
            profile,
            targets,
            plan: keep ? fresh.map((d, i) => (d.date < now ? s.plan[i] : d)) : fresh,
            logs: !keep && s.profile?.id === DEMO_PROFILE_ID ? {} : s.logs,
            groceryChecks: {},
            // Approved changes still hold unless the new answers lead to a new target.
            adjustments: keep && s.targets?.calorieTarget === targets.calorieTarget ? s.adjustments : [],
          };
        });
      },

      startNewThirtyDays: () => {
        offered.current.clear();
        update((s) => {
          if (!s.profile || !s.targets) return s;
          const profile = { ...s.profile, startDate: todayKey() };
          // Whatever was working at the end of the last 30 days is the new starting point.
          const targets = targetsOn({ targets: s.targets, adjustments: s.adjustments }, todayKey());
          return { ...s, profile, targets, plan: generatePlan(profile), groceryChecks: {}, adjustments: [] };
        });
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

  return useMemo(() => ({ state, today, ...actions }), [state, today, actions]);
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
