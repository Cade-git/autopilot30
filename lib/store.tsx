"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { deleteCustomRecipeRemote, fetchAccess, fetchCustomRecipes, fetchDemo, fetchPlan, postJson, postSync, saveCustomRecipeRemote } from "./api";
import type { Failure } from "./api";
import { missingRequiredQuizFields } from "./profile/required";
import { keepAllergensOut, planIdFor } from "./allergyGuard";
import { decide, targetsOn } from "./checkin";
import { applyWeeklyCheck, planCheckIn, restartWeek } from "./weekly";
import { hasAllergies, isSafeMeal } from "./logic/allergens";
import { fitOf, isPersonalKey, type Personal } from "./logic/personal";
import { recordTap, type TasteTap } from "./logic/taste";
import { todayKey } from "./dates";
import { isDemo, isFilming } from "./demo";
import { hasCompletedQuiz, isPlaceholderProfile } from "./onboardingGate";
import { mergeQuizOnSignIn } from "./quizMerge";
import { applyCycleAdaptation } from "./adaptation";
import { applyDemoQuiz, carryAdjustments, applyFinishSetup, applyLocalQuiz, enterDemoApp as unlockDemoApp, rebuildFuturePlan, rebuildUpcomingPlan, refreshLaterWeeks, restartDemoPlan, withRebuiltPlan } from "./demoPlan";
import { createQuickDemoState } from "./demoSeed";
import type { PlanBuildPrefs } from "./demoPlan";
import {
  bootDemoState,
  demoEntryReset,
  demoPathOpen,
  demoQueryOpen,
  demoSessionActive,
  saveDemoState,
  startDemoSession,
  stopDemoSession,
  stripDemoQuery,
} from "./demoSession";
import {
  bootFilmingState,
  filmingPathOpen,
  filmingQueryOpen,
  filmingSessionActive,
  saveFilmingState,
  startFilmingSession,
  stopFilmingSession,
  stripFilmingQuery,
} from "./filming";
import { checkKey } from "./groceries";
import { normalizeCustomRecipes, type CustomRecipe } from "./logic/customRecipes";
import { toggleFavoriteMealIds } from "./logic/favorites";
import { keepLivedDays } from "./livedPlan";
import { findSwap, getMeal, mealsForPlan, recentMealIds, setCustomMeals, targetSlot } from "./plan";
import { missedDays } from "./progress";
import { emptyState } from "./state";
import { localStorageAdapter } from "./storage/localStorageAdapter";
import type { SyncMark } from "./storage/StorageAdapter";
import { isAppState } from "./storage/validate";
import { changesForSync, changesSince, fromEntries, markSent, merge, mergeTab, stable, toEntries } from "./sync";
import { isTransientSyncFailure, SYNC_RETRY_MS } from "./syncRetry";
import type { Entries } from "./sync";
import { normalizeFoodPrefList } from "./logic/foodPrefs";
import { clipReviewComment, parseReviewSubmission } from "./review/comment";
import type { LoggedFood } from "./logic/loggedFood";
import type { NotificationPrefs } from "./logic/notifications";
import {
  addWaterIntake,
  clampWaterTargetOz,
  normalizeWaterUnit,
  undoWaterIntake,
  waterOzFromLog,
  type WaterUnit,
} from "./logic/water";
import {
  appendWorkoutLog,
  normalizeWorkoutMode,
  removeQuickWorkoutLog,
  upsertQuickWorkoutLog,
  type GuidedRoutine,
  type WorkoutLog,
  type WorkoutMode,
} from "./logic/workouts";
import type { AppState, DailyLog, Meal, MealSlot, PlannedMeal, UserProfile } from "./types";

/** Swap this one line to change where data is stored. */
const storage = localStorageAdapter;

/** What the server needs to know about a person to make a plan. */
const fitFor = (personal: Personal) => ({ ...fitOf(personal), ...(personal.usualSteps ? { usualSteps: personal.usualSteps.band } : {}) });

/** Remembers a tap on a meal. With `refresh`, weeks they have not shopped for are picked again. */
function learn(s: AppState, mealId: string | undefined, tap: TasteTap, refresh = false): AppState {
  if (!mealId) return s;
  const next = { ...s, personal: { ...s.personal, taste: recordTap(s.personal.taste, mealId, tap, todayKey()) } };
  return refresh && !isDemo(s) && !isFilming(s) ? refreshLaterWeeks(next, todayKey()) : next;
}

export type QuizAnswers = Omit<UserProfile, "id" | "startDate" | "createdAt">;

const newPlanId = () => crypto.randomUUID();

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
  /** Goes up each time the app was opened or came back and has the latest from the account. */
  const [opened, setOpened] = useState(0);
  /** True after `/api/access` answered. Offline, a signed-in cookie must not look signed out. */
  const [sessionKnown, setSessionKnown] = useState(false);
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [accountUser, setAccountUser] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const ref = useRef<AppState>(emptyState());
  /** Meals already offered per "date|slot", so repeated swaps cycle through options. */
  const offered = useRef(new Map<string, Set<string>>());

  const mark = useRef<SyncMark | null>(null);
  const syncing = useRef<Promise<void> | null>(null);
  const timer = useRef(0);
  const retryTimer = useRef(0);
  const syncRetries = useRef(0);
  /** The account whose data has been read since the app was opened. */
  const readFrom = useRef<string | null>(null);

  /** The sample user as it was loaded. */
  const sample = useRef<AppState | null>(null);
  /** What this tab last saw stored on the device. */
  const stored = useRef<Entries>({});
  /** The server refused a sync, so what we believe about who is signed in or paying is out of date. */
  const refused = useRef(false);
  const startAgain = useRef<() => void>(() => {});
  /** Signed out: this page is about to go away and must not write the old account's data back. */
  const left = useRef(false);
  /** Hidden filming session: local-only, never mixed with the real account copy. */
  const filming = useRef(false);
  /** Hidden quiz demo session: local-only, never mixed with filming fixtures or a real account. */
  const demoSession = useRef(false);

  const store = useCallback(() => {
    if (left.current) return;
    let state = ref.current;
    if (filming.current || isFilming(state)) {
      saveFilmingState(state);
      stored.current = toEntries(state);
      return;
    }
    if (demoSession.current) {
      saveDemoState(state);
      stored.current = toEntries(state);
      return;
    }
    if (isDemo(state)) {
      // The sample is there to look around in: taps show on screen, but are never saved anywhere.
      sample.current ??= state;
      state = { ...sample.current, access: state.access, settings: state.settings };
    } else sample.current = null;
    storage.save({ state, sync: mark.current });
    stored.current = toEntries(ref.current);
  }, []);
  const show = useCallback((given: AppState) => {
    setCustomMeals(given.customRecipes);
    const s = keepAllergensOut(given, todayKey());
    ref.current = s;
    store();
    setState(s);
  }, [store]);

  /**
   * Sends this device's changes to the account and takes in those of other devices. Everything is on the device
   * first, so nothing is lost when this fails: it is tried again after the next change, or when the app
   * is opened or back online.
   */
  const syncNow = useCallback(async (onlyChanges = false): Promise<void> => {
    if (syncing.current) await syncing.current;
    if (syncing.current) return syncing.current; // someone else waiting got there first
    const retryLater = () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      if (syncRetries.current >= 3) return;
      syncRetries.current += 1;
      window.clearTimeout(retryTimer.current);
      retryTimer.current = window.setTimeout(() => void syncNow(true), SYNC_RETRY_MS);
    };
    const run = async () => {
      try {
        for (let round = 0; round < 5; round++) {
          let m = mark.current;
          if (!m || isDemo(ref.current) || filming.current || demoSession.current || isFilming(ref.current)) return;
          const sent = toEntries(ref.current);
          const paid = ref.current.access === "paid";
          const changes = changesForSync(m.saved, ref.current, m.rev, paid);
          const pending = Object.keys(changes).length > 0;
          if (!pending && (onlyChanges || round > 0)) return;
          if (pending) {
            m = mark.current = { ...m, saved: markSent(m.saved, changes) };
            store();
          }
          const answer = await postSync(m.user, m.rev, changes);
          if (answer === "stop") refused.current = true;
          if (isTransientSyncFailure(answer)) {
            retryLater();
            return;
          }
          if (typeof answer === "string" || mark.current !== m || isDemo(ref.current) || filming.current || demoSession.current || isFilming(ref.current)) return;

          const now = toEntries(ref.current);
          const merged = merge(answer.entries, m.saved, sent, now);
          const next = fromEntries(merged.now, ref.current);
          if (!isAppState(next)) {
            retryLater();
            return;
          }
          mark.current = { user: m.user, rev: answer.rev, saved: merged.saved };
          readFrom.current = m.user;
          syncRetries.current = 0;
          setLastSyncedAt(new Date().toISOString());
          if (stable(toEntries(next)) === stable(now)) store();
          else show(next);
          if (!pending) return;
          // Only the personal answers are left and the server can't take them yet. The next change tries again.
          if (answer.personalLater && Object.keys(changes).every(isPersonalKey)) return;
        }
      } catch {
        // Local state is already saved. Retry on the next change, reconnect, or this delay.
        retryLater();
      }
    };
    syncing.current = run().finally(() => { syncing.current = null; });
    return syncing.current;
  }, [show, store]);

  useEffect(() => {
    const demoEntry = demoQueryOpen() || demoPathOpen();
    const filmingOn = filmingQueryOpen() || filmingPathOpen() || (!demoEntry && filmingSessionActive());
    const demoOn = !filmingOn && (demoEntry || demoSessionActive());
    filming.current = filmingOn;
    demoSession.current = demoOn;
    const path = typeof window === "undefined" ? "" : window.location.pathname;
    const realQuizOrSignIn = path === "/signin" || path === "/login" || path === "/onboarding" || path.startsWith("/onboarding/");
    if (demoOn && realQuizOrSignIn && !demoPathOpen() && !demoQueryOpen()) {
      stopDemoSession();
      demoSession.current = false;
    }
    const demoActive = demoSession.current;
    if (filmingOn) {
      stopDemoSession();
      startFilmingSession();
      const todayNow = todayKey();
      ref.current = bootFilmingState(todayNow, filmingQueryOpen() || filmingPathOpen());
      mark.current = null;
      sample.current = null;
      stored.current = toEntries(ref.current);
      saveFilmingState(ref.current);
      setState(ref.current);
      setToday(todayNow);
      setChecked(true);
      stripFilmingQuery();
    } else if (demoActive) {
      stopFilmingSession();
      startDemoSession();
      const todayNow = todayKey();
      ref.current = bootDemoState(demoEntryReset());
      mark.current = null;
      sample.current = null;
      stored.current = toEntries(ref.current);
      saveDemoState(ref.current);
      setState(ref.current);
      setToday(todayNow);
      setChecked(true);
      stripDemoQuery();
    } else {
      const saved = storage.load();
      mark.current = saved?.sync ?? null;
      ref.current = saved?.state ?? emptyState();
      stored.current = toEntries(ref.current);
      sample.current = isDemo(ref.current) ? ref.current : null;
      setState(ref.current);
    }

    let first = true;
    /** Asks who is signed in, then brings this device up to date. */
    const start = async () => {
      if (filming.current) {
        setChecked(true);
        return;
      }
      if (demoSession.current) {
        const access = await fetchAccess();
        if (!access?.user) {
          setChecked(true);
          return;
        }
        // A real sign-in leaves the demo so placeholder quiz data cannot become the account plan.
        stopDemoSession();
        demoSession.current = false;
        const saved = storage.load();
        mark.current = saved?.sync ?? null;
        ref.current = saved?.state ?? emptyState();
        stored.current = toEntries(ref.current);
        sample.current = isDemo(ref.current) ? ref.current : null;
        setState(ref.current);
      }
      const access = await fetchAccess();
      if (access) {
        const { user, paid, email } = access;
        setSessionKnown(true);
        setAccountEmail(email ?? null);
        setAccountUser(user ?? null);
        // Subscribers may look at the sample user too, but it must not greet somebody who just subscribed.
        const demoIsOver = paid && isDemo(ref.current) && (first || ref.current.access !== "paid");
        first = false;
        const before = ref.current;
        if (user && (mark.current?.user !== user || demoIsOver)) {
          // Sign-in must never wipe quiz answers already on this device.
          // Pull the account first so a complete saved plan is not overwritten by an empty local copy.
          const local = isPlaceholderProfile(ref.current) ? { ...emptyState(), settings: ref.current.settings } : ref.current;
          mark.current = { user, rev: 0, saved: {} };
          const pulled = await postSync(user, 0, {});
          if (pulled && typeof pulled !== "string") {
            const remote = fromEntries(pulled.entries, { ...emptyState(), settings: local.settings });
            const merged = mergeQuizOnSignIn(local, remote);
            mark.current = { user, rev: pulled.rev, saved: pulled.entries };
            readFrom.current = user;
            ref.current = merged;
          } else {
            ref.current = local;
          }
        }
        const level = paid ? "paid" : isDemo(ref.current) ? "demo" : "none";
        if (ref.current.access !== level || before !== ref.current) show({ ...ref.current, access: level });
        if (user) await syncNow();
        if (user && paid) {
          const remote = await fetchCustomRecipes();
          if (remote) {
            const local = ref.current.customRecipes ?? [];
            const localById = new Map(local.map((recipe) => [recipe.id, recipe]));
            const merged = normalizeCustomRecipes([
              ...remote.map((recipe) => ({ ...recipe, portionMultiplier: localById.get(recipe.id)?.portionMultiplier ?? recipe.portionMultiplier })),
              ...local.filter((recipe) => !remote.some((row) => row.id === recipe.id)),
            ]);
            if (JSON.stringify(merged) !== JSON.stringify(ref.current.customRecipes ?? [])) {
              show({ ...ref.current, customRecipes: merged });
            } else setCustomMeals(merged);
          }
        }
        refused.current = false;
      }
      setChecked(true); // Offline: keep what the last check said.
    };
    const open = () => void start().finally(() => setOpened((n) => n + 1));
    startAgain.current = open;
    open();

    const refresh = () => {
      setToday(todayKey());
      if (document.visibilityState !== "visible") {
        window.clearTimeout(timer.current);
        void syncNow(true); // before the phone puts the app to sleep
      } else open();
    };
    const stopWatching = storage.watch((other) => {
      if (filming.current || demoSession.current) return;
      // Signed out or switched accounts in another tab: nothing of the old account may stay here.
      if (mark.current && other?.sync?.user !== mark.current.user) {
        left.current = true;
        mark.current = null;
        return window.location.reload();
      }
      if (!other || isDemo(other.state) || isDemo(ref.current)) return;
      const theirs = toEntries(other.state);
      const next = keepAllergensOut(fromEntries(mergeTab(stored.current, theirs, toEntries(ref.current)), ref.current), todayKey());
      stored.current = theirs;
      if (!isAppState(next)) return;
      ref.current = next;
      setState(next);
    });
    // An installed PWA can stay open overnight: re-read the date when it wakes.
    setToday(todayKey());
    const clock = window.setInterval(() => setToday(todayKey()), 60_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    // The back button can bring a page back exactly as it was, with the old account still in memory.
    const revive = () => { if (left.current) window.location.reload(); };
    window.addEventListener("pageshow", revive);
    return () => {
      window.clearInterval(clock);
      window.clearTimeout(timer.current);
      window.clearTimeout(retryTimer.current);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
      window.removeEventListener("pageshow", revive);
      stopWatching();
    };
  }, [show, syncNow]);

  const update = useCallback((fn: (s: AppState) => AppState) => {
    show(fn(ref.current));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      await syncNow(true);
      if (refused.current) startAgain.current();
    }, 800);
  }, [show, syncNow]);

  const actions = useMemo(
    () => ({
      /** Opens the sample user. Returns false when it could not be loaded. */
      startDemo: async (): Promise<boolean> => {
        const s = ref.current;
        if (filming.current || demoSession.current || isFilming(s)) return true;
        if (s.profile && s.access !== "none") return true;
        const demo = await fetchDemo(todayKey(), 7);
        if (!demo) return false;
        sample.current = null;
        update(() => ({ ...demo, access: s.access === "paid" ? "paid" : "demo" }));
        return true;
      },

      /** day 16: the sample user's weight has stopped moving. */
      reloadDemo: async (day: 7 | 16 = 7): Promise<boolean> => {
        if (!isDemo(ref.current)) return false;
        const demo = await fetchDemo(todayKey(), day);
        if (!demo) return false;
        sample.current = null;
        offered.current.clear();
        update((s) => ({ ...demo, access: s.access }));
        return true;
      },

      /** Records the answer to the current check-in. An approved change starts tomorrow. */
      answerCheckIn: (approved: boolean) =>
        update((s) => {
          if (!s.profile || !s.targets) return s;
          const checkIn = planCheckIn({ ...s, profile: s.profile, targets: s.targets }, todayKey());
          return checkIn ? { ...s, adjustments: [...s.adjustments, decide(checkIn, approved, todayKey())] } : s;
        }),

      /**
       * edit = true keeps the start date, logs, and everything before today.
       * Otherwise a new 30 days starts now (and sample demo logs are dropped).
       */
      completeQuiz: async (answers: QuizAnswers, edit: boolean, prefs?: PlanBuildPrefs): Promise<Failure | null> => {
        if (demoSession.current) {
          const made = applyDemoQuiz(ref.current, answers, todayKey(), edit && !!ref.current.profile, prefs);
          if (typeof made === "string") return made;
          offered.current.clear();
          update(() => made);
          return null;
        }
        // Cold visitors can build a Day-1 preview before paying. The paid API still owns account plans.
        if (ref.current.access !== "paid") {
          const made = applyLocalQuiz(ref.current, answers, todayKey(), edit && !!ref.current.profile, undefined, prefs);
          if (typeof made === "string") return made;
          offered.current.clear();
          update(() => made);
          return null;
        }
        // A new device must first learn whether the account already has a plan, or this one would replace it.
        if (!ref.current.profile || isDemo(ref.current)) {
          if (isDemo(ref.current)) {
            if (mark.current) mark.current = { user: mark.current.user, rev: 0, saved: {} };
            readFrom.current = null;
            show({ ...emptyState(), access: "paid", settings: ref.current.settings });
          }
          await syncNow();
          if (!mark.current || readFrom.current !== mark.current.user) return "offline";
          if (ref.current.profile) return null;
        }
        const now = todayKey();
        const keep = edit && !isDemo(ref.current) ? ref.current.profile : null;
        const profile: UserProfile = {
          ...answers,
          id: keep?.id ?? `user-${Date.now()}`,
          startDate: keep?.startDate ?? now,
          createdAt: keep?.createdAt ?? new Date().toISOString(),
        };
        const made = await fetchPlan(
          profile,
          ref.current.favoriteMealIds,
          prefs?.foodDislikes ? [...prefs.foodDislikes] : ref.current.foodDislikes,
          prefs?.foodLikes ? [...prefs.foodLikes] : ref.current.foodLikes,
          ref.current.customRecipes,
          fitFor(prefs?.personal ?? ref.current.personal),
        );
        if (typeof made === "string") return made;
        offered.current.clear();
        update((s) => ({
          ...s,
          access: "paid",
          planId: newPlanId(),
          profile,
          targets: made.targets,
          plan: keep ? keepLivedDays(s.plan, made.plan, now) : made.plan,
          personal: restartWeek(prefs?.personal ?? s.personal, now),
          logs: isDemo(s) ? {} : s.logs,
          groceryChecks: {},
          cycleNumber: keep ? (s.cycleNumber ?? 1) : 1,
          cycleStartDate: keep ? (s.cycleStartDate || profile.startDate) : profile.startDate,
          foodDislikes: prefs?.foodDislikes ? normalizeFoodPrefList(prefs.foodDislikes) : s.foodDislikes,
          foodLikes: prefs?.foodLikes ? normalizeFoodPrefList(prefs.foodLikes) : s.foodLikes,
          workoutMode: prefs?.workoutMode ? normalizeWorkoutMode(prefs.workoutMode) : s.workoutMode,
          // Approved changes still hold unless the new answers lead to a new target.
          adjustments: keep ? carryAdjustments(s, made.targets) : [],
        }));
        return null;
      },

      /**
       * Completes missing quiz answers on an existing saved plan. Rebuilds meals
       * and keeps logs, cycle dates, review-prompt state, water, and workouts.
       */
      finishSetup: async (answers: QuizAnswers, prefs?: PlanBuildPrefs): Promise<Failure | null> => {
        const s = ref.current;
        if (!s.profile || !s.targets || !s.plan.length) return "offline";
        const now = todayKey();
        const profile: UserProfile = {
          ...answers,
          id: s.profile.id || `user-${Date.now()}`,
          startDate: s.profile.startDate || s.plan[0]?.date || now,
          createdAt: s.profile.createdAt || new Date().toISOString(),
          units: answers.units ?? s.profile.units ?? "imperial",
        };
        if (demoSession.current || filming.current || isFilming(s) || isDemo(s) || s.access !== "paid") {
          const made = applyFinishSetup(s, profile, now, prefs);
          if (typeof made === "string") return made;
          offered.current.clear();
          update(() => made);
          return null;
        }
        const made = await fetchPlan(
          profile,
          s.favoriteMealIds,
          prefs?.foodDislikes ? [...prefs.foodDislikes] : s.foodDislikes,
          prefs?.foodLikes ? [...prefs.foodLikes] : s.foodLikes,
          s.customRecipes,
          fitFor(s.personal),
        );
        if (typeof made === "string") return made;
        offered.current.clear();
        update((cur) => {
          const next = applyFinishSetup(
            { ...cur, profile, targets: made.targets, plan: made.plan },
            profile,
            now,
            prefs,
          );
          if (typeof next === "string") return cur;
          const plan = keepLivedDays(cur.plan, made.plan, now);
          return { ...next, targets: made.targets, plan, planId: planIdFor(cur, plan) };
        });
        await syncNow(true);
        return null;
      },

      startNewThirtyDays: async (): Promise<Failure | null> => {
        const s = ref.current;
        if (!s.profile || !s.targets) return "offline";
        if (demoSession.current) {
          const next = restartDemoPlan(s, todayKey());
          if (!next) return "offline";
          offered.current.clear();
          update(() => next);
          return null;
        }
        const profile = { ...s.profile, startDate: todayKey() };
        const made = await fetchPlan(profile, s.favoriteMealIds, s.foodDislikes, s.foodLikes, s.customRecipes, fitFor(s.personal));
        if (typeof made === "string") return made;
        offered.current.clear();
        // Whatever was working at the end of the last 30 days is the new starting point.
        const targets = targetsOn({ targets: s.targets, adjustments: s.adjustments }, todayKey());
        update((cur) => ({
          ...cur,
          planId: newPlanId(),
          profile,
          targets,
          plan: made.plan,
          groceryChecks: {},
          adjustments: [],
          personal: restartWeek(cur.personal, profile.startDate),
          cycleNumber: (cur.cycleNumber ?? 1) + 1,
          cycleStartDate: profile.startDate,
        }));
        return null;
      },

      startNextCycle: async (): Promise<Failure | null> => {
        const next = applyCycleAdaptation(ref.current, todayKey());
        if (!next) return "offline";
        offered.current.clear();
        update(() => next);
        return null;
      },

      toggleEaten: (date: string, slot: MealSlot) =>
        update((s) => {
          const meal = s.plan.find((d) => d.date === date)?.meals.find((m) => m.slot === slot);
          if (!meal) return s;
          return learn(patchMeal(s, date, slot, { eaten: !meal.eaten }), meal.fastFoodOrderId ? undefined : meal.mealId, meal.eaten ? "uneaten" : "eaten");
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
        const next = findSwap(day, slot, s.profile, mealsForPlan(s.customRecipes), {
          recentMealIds: recentMealIds(s.plan, day.dayNumber),
          offeredMealIds: seen,
          favoriteMealIds: s.favoriteMealIds,
          foodDislikes: s.foodDislikes,
          foodLikes: s.foodLikes,
          fit: fitOf(s.personal),
        });
        if (!next) return null;
        // An already-seen pick means the cycle restarted.
        offered.current.set(key, seen.has(next.id) ? new Set([planned.mealId, next.id]) : seen.add(next.id));
        update((st) => learn(patchMeal(st, date, slot, { mealId: next.id, swapCount: planned.swapCount + 1 }), planned.mealId, "swapped_away", true));
        return next;
      },

      /** Put a chosen swap option on this slot. */
      chooseSwapMeal: (date: string, slot: MealSlot, mealId: string): Meal | null => {
        const s = ref.current;
        const day = s.plan.find((d) => d.date === date);
        const planned = day?.meals.find((m) => m.slot === slot);
        if (!day || !planned || planned.mealId === mealId || !isSafeMeal(getMeal(mealId), s.personal)) return null;
        update((st) => learn(patchMeal(st, date, slot, { mealId, swapCount: planned.swapCount + 1, fastFoodOrderId: undefined }), planned.mealId, "swapped_away", true));
        return getMeal(mealId);
      },

      /** Restores the meal that was on this slot before the last swap. */
      undoSwap: (date: string, slot: MealSlot, mealId: string, swapCount: number) =>
        update((s) => learn(patchMeal(s, date, slot, { mealId, swapCount }), mealId, "swap_undone", true)),

      /** Puts back a planned meal after an accidental library or recipe replace. */
      restorePlannedMeal: (
        date: string,
        slot: MealSlot,
        meal: Pick<PlannedMeal, "mealId" | "swapCount" | "eaten" | "fastFoodOrderId">,
      ) =>
        update((s) => patchMeal(s, date, slot, {
          mealId: meal.mealId,
          swapCount: meal.swapCount,
          eaten: meal.eaten,
          fastFoodOrderId: meal.fastFoodOrderId,
        })),


      /** Puts a library meal on the given day. Returns the slot, or null if it is already there. */
      placeMeal: (date: string, mealId: string): MealSlot | null => {
        const day = ref.current.plan.find((d) => d.date === date);
        if (!day || day.meals.some((m) => m.mealId === mealId && !m.fastFoodOrderId) || !isSafeMeal(getMeal(mealId), ref.current.personal)) return null;
        const slot = targetSlot(day, getMeal(mealId));
        const swapCount = (day.meals.find((m) => m.slot === slot)?.swapCount ?? 0) + 1;
        update((s) => patchMeal(s, date, slot, { mealId, swapCount, fastFoodOrderId: undefined }));
        return slot;
      },

      setFastFood: (date: string, slot: MealSlot, orderId: string | undefined) =>
        update((s) => (orderId && hasAllergies(s.personal) ? s : patchMeal(s, date, slot, { fastFoodOrderId: orderId }))),

      setSteps: (date: string, steps: number | undefined) =>
        update((s) => {
          const target = s.targets ? targetsOn({ ...s, targets: s.targets }, date).stepTarget : Infinity;
          const prev = s.logs[date];
          // Editing the number must not undo a manual "Mark steps done".
          const markedByHand = !!prev?.stepsDone && (prev.steps ?? 0) < target;
          return patchLog(s, date, { steps, stepsDone: markedByHand || (steps ?? 0) >= target });
        }),

      toggleStepsDone: (date: string) =>
        update((s) => patchLog(s, date, { stepsDone: !s.logs[date]?.stepsDone })),

      setWeight: (date: string, weightKg: number) => update((s) => patchLog(s, date, { weightKg })),

      /** Bottles of water on a day. Kept for older callers; new UI writes ounces. */
      setWater: (date: string, water: number) =>
        update((s) => patchLog(s, date, { water, waterOz: water > 0 ? water * 16 : 0, waterAdds: [] })),

      addWater: (date: string, amountOz: number) =>
        update((s) => {
          const log = s.logs[date];
          const next = addWaterIntake(waterOzFromLog(log), log?.waterAdds ?? [], amountOz);
          return patchLog(s, date, next);
        }),

      undoWater: (date: string) =>
        update((s) => {
          const log = s.logs[date];
          const next = undoWaterIntake(waterOzFromLog(log), log?.waterAdds ?? []);
          return patchLog(s, date, next);
        }),

      setWaterPrefs: (patch: { waterTargetOz?: number | null; waterUnit?: WaterUnit }) =>
        update((s) => ({
          ...s,
          waterTargetOz: patch.waterTargetOz === undefined ? s.waterTargetOz : patch.waterTargetOz == null ? null : clampWaterTargetOz(patch.waterTargetOz),
          waterUnit: patch.waterUnit === undefined ? s.waterUnit : normalizeWaterUnit(patch.waterUnit),
        })),

      setWorkout: (date: string, workout: boolean) => update((s) => patchLog(s, date, { workout })),

      markWorkoutDone: (date: string, routine: GuidedRoutine) =>
        update((s) => ({
          ...s,
          workoutLogs: upsertQuickWorkoutLog(s.workoutLogs, date, routine),
          logs: {
            ...s.logs,
            [date]: { ...(s.logs[date] ?? { date, stepsDone: false }), workout: true },
          },
        })),

      unmarkWorkout: (date: string) =>
        update((s) => ({
          ...s,
          workoutLogs: removeQuickWorkoutLog(s.workoutLogs, date),
          logs: {
            ...s.logs,
            [date]: { ...(s.logs[date] ?? { date, stepsDone: false }), workout: false },
          },
        })),

      setWorkoutMode: (workoutMode: WorkoutMode) =>
        update((s) => ({ ...s, workoutMode: normalizeWorkoutMode(workoutMode) })),

      saveWorkoutLog: (entry: Omit<WorkoutLog, "id"> & { id?: string }) =>
        update((s) => ({
          ...s,
          workoutLogs: appendWorkoutLog(s.workoutLogs, entry),
          logs: {
            ...s.logs,
            [entry.date]: { ...(s.logs[entry.date] ?? { date: entry.date, stepsDone: false }), workout: true },
          },
        })),

      /** Saves the quiz profile, likes, dislikes, targets, and 30-day plan to the signed-in account. */
      commitOnboarding: async (): Promise<void> => {
        await syncNow();
      },

      /** Push pending local changes now, used after Settings saves. */
      flushSync: async (): Promise<void> => {
        await syncNow(true);
      },

      /** Sends what is still unsaved, then removes everything from this device. Stops when something can't be saved, unless forced. */

      signOut: async (force: boolean): Promise<"done" | "unsaved" | "offline"> => {
        await syncNow(true);
        const m = mark.current;
        if (!force && m && !isDemo(ref.current) && !filming.current && !demoSession.current && !isFilming(ref.current) && Object.keys(changesSince(m.saved, toEntries(ref.current))).length) return "unsaved";
        if ((await postJson("/api/auth/signout")).status !== 200) return "offline";
        left.current = true;
        mark.current = null;
        storage.clear();
        return "done";
      },

      /** After the account was deleted. */
      forgetDevice: () => {
        left.current = true;
        mark.current = null;
        storage.clear();
      },

      forgiveMissedDays: () =>
        update((s) =>
          missedDays(s.plan, s.logs, todayKey()).reduce((acc, d) => patchLog(acc, d.date, { forgiven: true }), s),
        ),

      restoreLogs: (logs: AppState["logs"]) => update((s) => ({ ...s, logs })),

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

      restoreGroceryChecks: (groceryChecks: Record<string, boolean>) =>
        update((s) => ({ ...s, groceryChecks })),

      updateSettings: (patch: Partial<AppState["settings"]>) =>
        update((s) => ({ ...s, settings: { ...s.settings, ...patch } })),

      /** Heart or unheart a library meal, then re-weight tomorrow onward. Today stays intact. */
      toggleFavoriteMeal: (mealId: string) =>
        update((s) => {
          const favoriteMealIds = toggleFavoriteMealIds(s.favoriteMealIds, mealId);
          const learned = learn({ ...s, favoriteMealIds }, mealId, favoriteMealIds.includes(mealId) ? "favorite" : "unfavorite");
          return rebuildFuturePlan(learned, todayKey(), { favoriteMealIds });
        }),

      saveFoodPrefs: async (foodDislikes: string[], foodLikes: string[]): Promise<Failure | null> => {
        const s = ref.current;
        const nextDislikes = normalizeFoodPrefList(foodDislikes);
        const nextLikes = normalizeFoodPrefList(foodLikes);
        if (!s.profile || !s.targets) {
          update((cur) => ({ ...cur, foodDislikes: nextDislikes, foodLikes: nextLikes }));
          return null;
        }
        if (demoSession.current || filming.current || isFilming(s) || isDemo(s) || s.access !== "paid") {
          const made = rebuildUpcomingPlan(s, todayKey(), s.profile, { foodDislikes: nextDislikes, foodLikes: nextLikes });
          if (typeof made === "string") return made;
          offered.current.clear();
          update(() => made);
          await syncNow(true);
          return null;
        }
        const made = await fetchPlan(s.profile, s.favoriteMealIds, nextDislikes, nextLikes, s.customRecipes, fitFor(s.personal));
        if (typeof made === "string") return made;
        offered.current.clear();
        const now = todayKey();
        update((cur) => withRebuiltPlan({ ...cur, foodDislikes: nextDislikes, foodLikes: nextLikes }, s.profile!, made.targets, made.plan, now));
        await syncNow(true);
        return null;
      },

      updatePlanSettings: async (patch: Partial<Pick<UserProfile, "startWeightKg" | "goalWeightKg" | "pace" | "mealsPerDay" | "dietPreference" | "dailyStepTarget" | "activityLevel">>, extra?: Pick<Personal, "snack">): Promise<Failure | null> => {
        const s = extra ? { ...ref.current, personal: { ...ref.current.personal, ...extra } } : ref.current;
        if (!s.profile) return "offline";
        const profile = { ...s.profile, ...patch };
        if (profile.dailyStepTarget === undefined) delete profile.dailyStepTarget;
        if (demoSession.current || filming.current || isFilming(s) || isDemo(s) || s.access !== "paid") {
          const made = rebuildUpcomingPlan(s, todayKey(), profile);
          if (typeof made === "string") return made;
          offered.current.clear();
          update(() => made);
          await syncNow(true);
          return null;
        }
        const made = await fetchPlan(profile, s.favoriteMealIds, s.foodDislikes, s.foodLikes, s.customRecipes, fitFor(s.personal));
        if (typeof made === "string") return made;
        offered.current.clear();
        const now = todayKey();
        update((cur) => withRebuiltPlan({ ...cur, personal: { ...cur.personal, ...extra } }, profile, made.targets, made.plan, now));
        await syncNow(true);
        return null;
      },

      /**
       * Allergies, usual steps, cooking time, budget and snack. The meals are picked again on this device, so an
       * allergy counts right away even without a connection. Nothing is saved when no meals would be left.
       */
      savePersonal: async (patch: Partial<Pick<Personal, "allergies" | "customAllergens" | "usualSteps" | "cookTime" | "budget" | "snack">>, mealsPerDay?: 2 | 3): Promise<Failure | null> => {
        const s = ref.current;
        const personal = { ...s.personal, ...patch };
        if (!s.profile || !s.targets) {
          update((cur) => ({ ...cur, personal: { ...cur.personal, ...patch } }));
          return null;
        }
        const profile = mealsPerDay ? { ...s.profile, mealsPerDay } : s.profile;
        const made = rebuildUpcomingPlan(s, todayKey(), profile, { personal });
        if (typeof made === "string") return made;
        offered.current.clear();
        update(() => made);
        await syncNow(true);
        return null;
      },

      closePersonalizeCard: () => update((s) => ({ ...s, personal: { ...s.personal, moreClosed: true } })),

      closeWeeklyNote: () =>
        update((s) => {
          const weekly = s.personal.weekly;
          const last = weekly?.changes.at(-1);
          return weekly && last ? { ...s, personal: { ...s.personal, weekly: { ...weekly, noteClosed: last.date } } } : s;
        }),

      updateNotifications: (notifications: NotificationPrefs) =>
        update((s) => ({ ...s, settings: { ...s.settings, notifications } })),

      saveCustomRecipe: async (recipe: CustomRecipe): Promise<Failure | null> => {
        const recipes = normalizeCustomRecipes([recipe, ...(ref.current.customRecipes ?? []).filter((r) => r.id !== recipe.id)]);
        setCustomMeals(recipes);
        const s = { ...ref.current, customRecipes: recipes };
        if (s.profile && s.targets) {
          if (demoSession.current || filming.current || isFilming(s) || isDemo(s) || s.access !== "paid") {
            const made = rebuildUpcomingPlan(s, todayKey(), s.profile, { customRecipes: recipes });
            if (typeof made === "string") return made;
            offered.current.clear();
            update(() => made);
          } else {
            const made = await fetchPlan(s.profile, s.favoriteMealIds, s.foodDislikes, s.foodLikes, recipes, fitFor(s.personal));
            if (typeof made === "string") {
              update(() => s);
              return made;
            }
            offered.current.clear();
            const now = todayKey();
            update((cur) => withRebuiltPlan({ ...cur, customRecipes: recipes }, s.profile!, made.targets, made.plan, now));
          }
        } else {
          update(() => s);
        }
        if (ref.current.access === "paid" && !demoSession.current && !filming.current) void saveCustomRecipeRemote(recipe);
        return null;
      },

      deleteCustomRecipe: async (id: string): Promise<void> => {
        const recipes = (ref.current.customRecipes ?? []).filter((r) => r.id !== id);
        setCustomMeals(recipes);
        const s = { ...ref.current, customRecipes: recipes };
        if (s.profile && s.targets) {
          if (demoSession.current || filming.current || isFilming(s) || isDemo(s) || s.access !== "paid") {
            const made = rebuildUpcomingPlan(s, todayKey(), s.profile, { customRecipes: recipes });
            if (typeof made !== "string") {
              offered.current.clear();
              update(() => made);
            } else update(() => s);
          } else {
            const made = await fetchPlan(s.profile, s.favoriteMealIds, s.foodDislikes, s.foodLikes, recipes, fitFor(s.personal));
            if (typeof made === "string") update(() => s);
            else {
              offered.current.clear();
              const now = todayKey();
              update((cur) => withRebuiltPlan({ ...cur, customRecipes: recipes }, s.profile!, made.targets, made.plan, now));
            }
          }
        } else update(() => s);
        if (ref.current.access === "paid" && !demoSession.current && !filming.current) void deleteCustomRecipeRemote(id);
      },

      logFood: (date: string, food: LoggedFood) =>
        update((s) => {
          const prev = s.logs[date]?.extraFoods ?? [];
          return patchLog(s, date, { extraFoods: [...prev, food] });
        }),

      removeLoggedFood: (date: string, foodId: string) =>
        update((s) => patchLog(s, date, { extraFoods: (s.logs[date]?.extraFoods ?? []).filter((f) => f.id !== foodId) })),

      markReviewPromptShown: () =>
        update((s) => (s.reviewPromptShownAt ? s : { ...s, reviewPromptShownAt: new Date().toISOString() })),

      dismissReviewPrompt: () =>
        update((s) => {
          if (s.reviewSubmittedAt) return s;
          const now = new Date().toISOString();
          return {
            ...s,
            reviewPromptShownAt: s.reviewPromptShownAt ?? now,
            reviewPromptDismissCount: (s.reviewPromptDismissCount ?? 0) + 1,
            reviewPromptLastDismissedAt: now,
          };
        }),

      submitAppReview: async (input: { rating: number; comment: string; canFeature: boolean; appDay: number }): Promise<void> => {
        const review = parseReviewSubmission({
          rating: input.rating,
          comment: clipReviewComment(input.comment),
          canFeature: input.canFeature,
          appDay: input.appDay,
        });
        if (!review) throw new Error("bad_review");
        if (filming.current || demoSession.current || isFilming(ref.current) || isDemo(ref.current)) {
          throw new Error("blocked");
        }
        const { status } = await postJson("/api/reviews", review);
        if (status !== 200) throw new Error("review_failed");
        update((s) => ({
          ...s,
          reviewPromptShownAt: s.reviewPromptShownAt ?? new Date().toISOString(),
          reviewSubmittedAt: new Date().toISOString(),
        }));
      },

      /** Fresh client-only quiz demo. Opening `/demo` always starts on question 1. */
      resetDemoSession: () => {
        stopFilmingSession();
        filming.current = false;
        demoSession.current = true;
        startDemoSession();
        mark.current = null;
        sample.current = null;
        offered.current.clear();
        const next = bootDemoState(true);
        ref.current = next;
        stored.current = toEntries(next);
        saveDemoState(next);
        setState(next);
        setToday(todayKey());
        setChecked(true);
      },

      /** Demo-only: keep the quiz-generated plan and open the live app without Stripe. */
      enterDemoApp: () => {
        if (!demoSession.current) return;
        update((s) => unlockDemoApp(s));
      },

      /** Skip the quiz and open the pre-populated demo app. Never writes the real account copy. */
      jumpToDemoApp: () => {
        stopFilmingSession();
        filming.current = false;
        demoSession.current = true;
        startDemoSession();
        mark.current = null;
        sample.current = null;
        offered.current.clear();
        const next = createQuickDemoState(todayKey());
        ref.current = next;
        stored.current = toEntries(next);
        saveDemoState(next);
        setState(next);
        setToday(todayKey());
        setChecked(true);
      },
    }),
    [show, syncNow, update],
  );

  // On opening the app and on a new day, after other devices' weigh-ins have arrived. Not right after a weigh-in,
  // so a typo can still be corrected before it counts.
  useEffect(() => {
    if (!opened || !today || !ref.current.profile || missingRequiredQuizFields(ref.current.profile).length) return;
    const next = applyWeeklyCheck(ref.current, today);
    if (next !== ref.current) update(() => next);
  }, [opened, today, update]);

  return useMemo(() => ({ state, today, checked, sessionKnown, accountEmail, accountUser, lastSyncedAt, ...actions }), [state, today, checked, sessionKnown, accountEmail, accountUser, lastSyncedAt, actions]);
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
