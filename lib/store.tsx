"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { fetchAccess, fetchDemo, fetchPlan, postJson, postSync } from "./api";
import type { Failure } from "./api";
import { decide, getCheckIn, targetsOn } from "./checkin";
import { ateOutFor, isAteOut, rebalance, undoAteOut } from "./rebalance";
import type { AteOut } from "./rebalance";
import { todayKey } from "./dates";
import { isDemo, isFilming } from "./demo";
import { hasCompletedQuiz } from "./onboardingGate";
import { applyCycleAdaptation } from "./adaptation";
import { applyDemoQuiz, applyLocalQuiz, enterDemoApp as unlockDemoApp, rebuildFuturePlan, rebuildUpcomingPlan, restartDemoPlan } from "./demoPlan";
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
import { isAppState, isEntry } from "./storage/validate";
import { attachPreview, changesForSync, changesSince, editTime, firstPart, fromEntries, markSent, merge, mergeTab, noteEdits, settleEdits, stable, timesFor, toEntries } from "./sync";
import { isTransientSyncFailure, SYNC_RETRY_MS } from "./syncRetry";
import type { Edits, Entries } from "./sync";
import { forgetPushDevice } from "./push";
import { normalizeFoodPrefList } from "./logic/foodPrefs";
import { clipReviewComment, parseReviewSubmission } from "./review/comment";
import { MAX_LOGGED_FOODS, type LoggedFood } from "./logic/loggedFood";
import type { PushPreferences } from "./logic/pushSchedule";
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

export type QuizAnswers = Omit<UserProfile, "id" | "startDate" | "createdAt">;

/** "local": nobody is signed in, or this is a demo. "waiting": saved here, and sent as soon as the server can be reached. */
export type SyncStatus = "local" | "saving" | "synced" | "waiting";

/** After a failed sync, when nothing else triggers one. */
const RETRY_MS = 20_000;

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

/** Takes a meal eaten out back, on the day and in the log together. */
function dropAteOut(s: AppState, date: string, foodId: string): AppState {
  const day = s.plan.find((d) => d.date === date);
  const foods = s.logs[date]?.extraFoods ?? [];
  if (!day || !s.targets) return patchLog(s, date, { extraFoods: foods.filter((f) => f.id !== foodId) });
  const next = undoAteOut(day, foods, targetsOn({ targets: s.targets, adjustments: s.adjustments }, date), foodId);
  return patchLog({ ...s, plan: s.plan.map((d) => (d === day ? next.day : d)) }, date, { extraFoods: next.foods });
}

function useAppStore() {
  const [state, setState] = useState<AppState | null>(null);
  const [today, setToday] = useState("");
  /** Whether the server has been asked about access (or could not be reached). */
  const [checked, setChecked] = useState(false);
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [accountUser, setAccountUser] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("local");
  const ref = useRef<AppState>(emptyState());
  /** Meals already offered per "date|slot", so repeated swaps cycle through options. */
  const offered = useRef(new Map<string, Set<string>>());

  const mark = useRef<SyncMark | null>(null);
  const syncing = useRef<Promise<void> | null>(null);
  const timer = useRef(0);
  const retryTimer = useRef(0);
  const syncRetries = useRef(0);
  /** When the values not sent yet were changed, and what is needed to tell the server's time. */
  const edits = useRef<Edits>({});
  const clock = useRef({ ahead: 0, seen: 0 });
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
    storage.save({ state, sync: mark.current && { ...mark.current, edits: edits.current, clock: clock.current.seen } });
    stored.current = toEntries(ref.current);
  }, []);
  const show = useCallback((s: AppState) => {
    setCustomMeals(s.customRecipes);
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
      retryTimer.current = window.setTimeout(() => void syncNow(), SYNC_RETRY_MS);
    };
    const run = async () => {
      let tried = "";
      for (let round = 0; round < 5; round++) {
        let m = mark.current;
        if (!m || isDemo(ref.current) || filming.current || demoSession.current || isFilming(ref.current)) return;
        const sent = toEntries(ref.current);
        const paid = ref.current.access === "paid";
        const all = changesForSync(m.saved, ref.current, m.rev, paid);
        // One value the server would refuse must not hold up everything else.
        const changes = firstPart(Object.fromEntries(Object.entries(all).filter(([k, v]) => isEntry(k, v))));
        const pending = Object.keys(changes).length > 0;
        if (!pending && (onlyChanges || round > 0)) return setSyncStatus(Object.keys(all).length ? "waiting" : "synced");
        // The server answered but could not take these (its database is a version behind): wait instead of insisting.
        const attempt = stable(changes);
        if (attempt === tried) return setSyncStatus("waiting");
        if (round > 0) tried = attempt;
        setSyncStatus("saving");
        if (pending) {
          m = mark.current = { ...m, saved: markSent(m.saved, changes) };
          store();
        }
        const at = editTime(Date.now(), clock.current.ahead, clock.current.seen);
        const answer = await postSync(m.user, m.rev, changes, timesFor(changes, edits.current, at));
        if (answer === "stop") refused.current = true;
        if (typeof answer === "string") {
          setSyncStatus("waiting");
          if (isTransientSyncFailure(answer)) retryLater();
          return;
        }
        if (mark.current !== m || isDemo(ref.current) || filming.current || demoSession.current || isFilming(ref.current)) return;

        const now = toEntries(ref.current);
        // What was not sent yet counts as changed since, so the answer does not overwrite it.
        const unsent = Object.keys(all).filter((k) => !(k in changes)).map((k) => [k, { unsent: true }]);
        const merged = merge(answer.entries, m.saved, { ...sent, ...Object.fromEntries(unsent) }, now);
        const next = fromEntries(merged.now, ref.current);
        if (!isAppState(next)) {
          console.error("The synced data could not be used");
          return setSyncStatus("waiting");
        }
        const syncedAt = new Date().toISOString();
        if (answer.clock) clock.current = { ahead: answer.clock - Date.now(), seen: Math.max(clock.current.seen, answer.clock) };
        edits.current = settleEdits(edits.current, changesSince(merged.saved, toEntries(next)));
        mark.current = { user: m.user, rev: answer.rev, saved: merged.saved, syncedAt };
        readFrom.current = m.user;
        syncRetries.current = 0;
        setLastSyncedAt(syncedAt);
        if (stable(toEntries(next)) === stable(now)) store();
        else show(next);
        if (!pending) return setSyncStatus("synced");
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
      edits.current = saved?.sync?.edits ?? {};
      clock.current = { ahead: 0, seen: saved?.sync?.clock ?? 0 };
      setLastSyncedAt(saved?.sync?.syncedAt ?? null);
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
        setAccountEmail(email ?? null);
        setAccountUser(user ?? null);
        // Subscribers may look at the sample user too, but it must not greet somebody who just subscribed.
        const demoIsOver = paid && isDemo(ref.current) && (first || ref.current.access !== "paid");
        first = false;
        const before = ref.current;
        if (user && (mark.current?.user !== user || demoIsOver)) {
          // Somebody else's data, or the sample user's: start from what the account holds.
          const clean: AppState = { ...emptyState(), settings: { ...ref.current.settings, reminders: undefined } };
          // A quiz preview built here before signing in joins the account, unless the account already has a plan.
          const preview = !mark.current && hasCompletedQuiz(ref.current) ? ref.current : null;
          if (preview) {
            const account = await postSync(user, 0, {}, {});
            if (typeof account === "string") {
              // Not reachable: leave the preview alone and look again next time.
              setSyncStatus("waiting");
              retryTimer.current = window.setTimeout(() => startAgain.current(), RETRY_MS);
              return setChecked(true);
            }
            edits.current = {};
            // What the preview adds differs from `saved`, so the sync below sends it, once they subscribe if the paywall is on.
            mark.current = { user, rev: account.rev, saved: account.entries };
            ref.current = attachPreview(account.entries, ref.current) ?? fromEntries(account.entries, clean);
          } else {
            edits.current = {};
            mark.current = { user, rev: 0, saved: {} };
            if (paid || !isDemo(ref.current)) ref.current = clean;
          }
        }
        const level = paid ? "paid" : isDemo(ref.current) ? "demo" : "none";
        if (ref.current.access !== level || before !== ref.current) show({ ...ref.current, access: level });
        if (user) await syncNow();
        refused.current = false;
      }
      setChecked(true); // Offline: keep what the last check said.
    };
    startAgain.current = () => void start();
    void start();

    const refresh = () => {
      setToday(todayKey());
      if (document.visibilityState !== "visible") {
        window.clearTimeout(timer.current);
        void syncNow(true); // before the phone puts the app to sleep
      } else void start();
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
      const next = fromEntries(mergeTab(stored.current, theirs, toEntries(ref.current)), ref.current);
      stored.current = theirs;
      if (!isAppState(next)) return;
      edits.current = { ...other.sync?.edits, ...edits.current };
      setCustomMeals(next.customRecipes);
      ref.current = next;
      setState(next);
    });
    // An installed PWA can stay open overnight: re-read the date when it wakes.
    setToday(todayKey());
    const dayTimer = window.setInterval(() => setToday(todayKey()), 60_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    // The back button can bring a page back exactly as it was, with the old account still in memory.
    const revive = () => { if (left.current) window.location.reload(); };
    window.addEventListener("pageshow", revive);
    return () => {
      window.clearInterval(dayTimer);
      window.clearTimeout(timer.current);
      window.clearTimeout(retryTimer.current);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
      window.removeEventListener("pageshow", revive);
      stopWatching();
    };
  }, [show, syncNow]);

  const update = useCallback((fn: (s: AppState) => AppState) => {
    const next = fn(ref.current);
    if (mark.current && !isDemo(next) && !filming.current && !demoSession.current) {
      const at = editTime(Date.now(), clock.current.ahead, clock.current.seen);
      const edited = noteEdits(edits.current, toEntries(ref.current), toEntries(next), at);
      if (edited !== edits.current && ref.current.access === "paid") setSyncStatus("saving");
      edits.current = edited;
    }
    show(next);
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
          const checkIn = getCheckIn({ ...s, profile: s.profile, targets: s.targets }, todayKey());
          return checkIn ? { ...s, adjustments: [...s.adjustments, decide(checkIn, approved, todayKey())] } : s;
        }),

      /**
       * edit = true keeps the start date, logs, and everything before today.
       * Otherwise a new 30 days starts now (and sample demo logs are dropped).
       */
      completeQuiz: async (answers: QuizAnswers, edit: boolean, prefs?: PlanBuildPrefs): Promise<Failure | null> => {
        if (demoSession.current) {
          const made = applyDemoQuiz(ref.current, answers, todayKey(), edit && !!ref.current.profile, prefs);
          if (made === "unhealthy") return "unhealthy";
          offered.current.clear();
          update(() => made);
          return null;
        }
        // Cold visitors can build a Day-1 preview before paying. The paid API still owns account plans.
        if (ref.current.access !== "paid") {
          const made = applyLocalQuiz(ref.current, answers, todayKey(), edit && !!ref.current.profile, undefined, prefs);
          if (made === "unhealthy") return "unhealthy";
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
        );
        if (typeof made === "string") return made;
        offered.current.clear();
        update((s) => ({
          ...s,
          access: "paid",
          planId: newPlanId(),
          profile,
          targets: made.targets,
          plan: keep ? made.plan.map((d, i) => (d.date < now ? s.plan[i] : d)) : made.plan,
          logs: isDemo(s) ? {} : s.logs,
          groceryChecks: {},
          cycleNumber: keep ? (s.cycleNumber ?? 1) : 1,
          cycleStartDate: keep ? (s.cycleStartDate || profile.startDate) : profile.startDate,
          foodDislikes: prefs?.foodDislikes ? normalizeFoodPrefList(prefs.foodDislikes) : s.foodDislikes,
          foodLikes: prefs?.foodLikes ? normalizeFoodPrefList(prefs.foodLikes) : s.foodLikes,
          // Approved changes still hold unless the new answers lead to a new target.
          adjustments: keep && s.targets?.calorieTarget === made.targets.calorieTarget ? s.adjustments : [],
        }));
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
        const made = await fetchPlan(profile, s.favoriteMealIds, s.foodDislikes, s.foodLikes, s.customRecipes);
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
          // Unticking a meal that was eaten out instead brings the planned one back.
          const out = ateOutFor(s.logs[date]?.extraFoods, slot);
          if (meal && out) return dropAteOut(s, date, out.id);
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
        const next = findSwap(day, slot, s.profile, mealsForPlan(s.customRecipes), {
          recentMealIds: recentMealIds(s.plan, day.dayNumber),
          offeredMealIds: seen,
          favoriteMealIds: s.favoriteMealIds,
          foodDislikes: s.foodDislikes,
          foodLikes: s.foodLikes,
        });
        if (!next) return null;
        // An already-seen pick means the cycle restarted.
        offered.current.set(key, seen.has(next.id) ? new Set([planned.mealId, next.id]) : seen.add(next.id));
        update((st) => patchMeal(st, date, slot, { mealId: next.id, swapCount: planned.swapCount + 1 }));
        return next;
      },

      /** Put a chosen swap option on this slot. */
      chooseSwapMeal: (date: string, slot: MealSlot, mealId: string): Meal | null => {
        const s = ref.current;
        const day = s.plan.find((d) => d.date === date);
        const planned = day?.meals.find((m) => m.slot === slot);
        if (!day || !planned || planned.mealId === mealId) return null;
        update((st) => patchMeal(st, date, slot, { mealId, swapCount: planned.swapCount + 1, fastFoodOrderId: undefined }));
        return getMeal(mealId);
      },

      /** Restores the meal that was on this slot before the last swap. */
      undoSwap: (date: string, slot: MealSlot, mealId: string, swapCount: number) =>
        update((s) => patchMeal(s, date, slot, { mealId, swapCount })),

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
        await forgetPushDevice();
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

      /** One line can stand for several keys (cups and tablespoons of the same thing). They are ticked together. */
      setGrocery: (weekIndex: number, itemKeys: readonly string[], checked: boolean) =>
        update((s) => ({
          ...s,
          groceryChecks: { ...s.groceryChecks, ...Object.fromEntries(itemKeys.map((k) => [checkKey(weekIndex, k), checked])) },
        })),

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
          return rebuildFuturePlan({ ...s, favoriteMealIds }, todayKey(), { favoriteMealIds });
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
          if (made === "unhealthy") return "unhealthy";
          offered.current.clear();
          update(() => made);
          await syncNow(true);
          return null;
        }
        const made = await fetchPlan(s.profile, s.favoriteMealIds, nextDislikes, nextLikes, s.customRecipes);
        if (typeof made === "string") return made;
        offered.current.clear();
        const now = todayKey();
        update((cur) => ({
          ...cur,
          foodDislikes: nextDislikes,
          foodLikes: nextLikes,
          targets: made.targets,
          plan: keepLivedDays(cur.plan, made.plan, now),
          groceryChecks: {},
        }));
        await syncNow(true);
        return null;
      },

      updatePlanSettings: async (patch: Partial<Pick<UserProfile, "startWeightKg" | "goalWeightKg" | "pace" | "mealsPerDay" | "dietPreference" | "dailyStepTarget" | "activityLevel">>): Promise<Failure | null> => {
        const s = ref.current;
        if (!s.profile) return "offline";
        const profile = { ...s.profile, ...patch };
        if (demoSession.current || filming.current || isFilming(s) || isDemo(s) || s.access !== "paid") {
          const made = rebuildUpcomingPlan(s, todayKey(), profile);
          if (made === "unhealthy") return "unhealthy";
          offered.current.clear();
          update(() => made);
          await syncNow(true);
          return null;
        }
        const made = await fetchPlan(profile, s.favoriteMealIds, s.foodDislikes, s.foodLikes, s.customRecipes);
        if (typeof made === "string") return made;
        offered.current.clear();
        const now = todayKey();
        update((cur) => ({
          ...cur,
          profile,
          targets: made.targets,
          plan: keepLivedDays(cur.plan, made.plan, now),
          groceryChecks: {},
          adjustments: cur.targets?.calorieTarget === made.targets.calorieTarget ? cur.adjustments : [],
        }));
        await syncNow(true);
        return null;
      },

      updateNotifications: (notifications: NotificationPrefs) =>
        update((s) => ({ ...s, settings: { ...s.settings, notifications } })),

      updateReminders: (reminders: PushPreferences) =>
        update((s) => ({ ...s, settings: { ...s.settings, reminders } })),

      /** Sends what is still waiting. Resolves once that worked or failed. */
      syncNow: () => syncNow(),

      saveCustomRecipe: async (recipe: CustomRecipe): Promise<Failure | null> => {
        const recipes = normalizeCustomRecipes([recipe, ...(ref.current.customRecipes ?? []).filter((r) => r.id !== recipe.id)]);
        setCustomMeals(recipes);
        const s = { ...ref.current, customRecipes: recipes };
        if (s.profile && s.targets) {
          if (demoSession.current || filming.current || isFilming(s) || isDemo(s) || s.access !== "paid") {
            const made = rebuildUpcomingPlan(s, todayKey(), s.profile, { customRecipes: recipes });
            if (made === "unhealthy") return "unhealthy";
            offered.current.clear();
            update(() => made);
          } else {
            const made = await fetchPlan(s.profile, s.favoriteMealIds, s.foodDislikes, s.foodLikes, recipes);
            if (typeof made === "string") {
              update(() => s);
              return made;
            }
            offered.current.clear();
            const now = todayKey();
            update((cur) => ({
              ...cur,
              customRecipes: recipes,
              targets: made.targets,
              plan: keepLivedDays(cur.plan, made.plan, now),
              groceryChecks: {},
            }));
          }
        } else {
          update(() => s);
        }
        return null;
      },

      deleteCustomRecipe: async (id: string): Promise<void> => {
        const recipes = (ref.current.customRecipes ?? []).filter((r) => r.id !== id);
        setCustomMeals(recipes);
        const s = { ...ref.current, customRecipes: recipes };
        if (s.profile && s.targets) {
          if (demoSession.current || filming.current || isFilming(s) || isDemo(s) || s.access !== "paid") {
            const made = rebuildUpcomingPlan(s, todayKey(), s.profile, { customRecipes: recipes });
            if (made !== "unhealthy") {
              offered.current.clear();
              update(() => made);
            } else update(() => s);
          } else {
            const made = await fetchPlan(s.profile, s.favoriteMealIds, s.foodDislikes, s.foodLikes, recipes);
            if (typeof made === "string") update(() => s);
            else {
              offered.current.clear();
              const now = todayKey();
              update((cur) => ({
                ...cur,
                customRecipes: recipes,
                targets: made.targets,
                plan: keepLivedDays(cur.plan, made.plan, now),
                groceryChecks: {},
              }));
            }
          }
        } else update(() => s);
      },

      logFood: (date: string, food: LoggedFood) =>
        update((s) => {
          const prev = s.logs[date]?.extraFoods ?? [];
          return prev.length >= MAX_LOGGED_FOODS ? s : patchLog(s, date, { extraFoods: [...prev, food] });
        }),

      removeLoggedFood: (date: string, foodId: string) =>
        update((s) => {
          const foods = s.logs[date]?.extraFoods ?? [];
          return foods.some((f) => f.id === foodId && isAteOut(f))
            ? dropAteOut(s, date, foodId)
            : patchLog(s, date, { extraFoods: foods.filter((f) => f.id !== foodId) });
        }),

      /** Eating out: logs the meal and fits the rest of that day around it (lib/rebalance.ts). Its id, or null when the log is full. */
      logAteOut: (date: string, meal: AteOut): string | null => {
        const id = `ate-out-${Date.now()}`;
        const foods = ref.current.logs[date]?.extraFoods ?? [];
        if (!ref.current.targets || foods.length >= MAX_LOGGED_FOODS || !ref.current.plan.some((d) => d.date === date)) return null;
        update((s) => {
          const day = s.plan.find((d) => d.date === date)!;
          const next = rebalance(day, foods, targetsOn({ targets: s.targets!, adjustments: s.adjustments }, date), meal, id);
          return patchLog({ ...s, plan: s.plan.map((d) => (d === day ? next.day : d)) }, date, { extraFoods: next.foods });
        });
        return id;
      },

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

  return useMemo(() => ({ state, today, checked, accountEmail, accountUser, lastSyncedAt, syncStatus, ...actions }), [state, today, checked, accountEmail, accountUser, lastSyncedAt, syncStatus, actions]);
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
