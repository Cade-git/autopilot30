"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { deleteCustomRecipeRemote, fetchAccess, fetchCustomRecipes, fetchDemo, fetchPlan, postJson, postSync, saveCustomRecipeRemote, saveRecipePlanMode } from "./api";
import { countStep } from "./insights/funnel";
import type { Failure } from "./api";
import { decide, getCheckIn, targetsOn } from "./checkin";
import { todayKey } from "./dates";
import { isDemo, isFilming } from "./demo";
import { clearOnboardingDraft, reconcileOnboardingDraftOwner } from "./onboardingDraft";
import { hasCompletedQuiz, isPlaceholderProfile } from "./onboardingGate";
import { mergeQuizOnSignIn } from "./quizMerge";
import { removeRecipe } from "./composePlan";
import { applyDemoQuiz, applyFinishSetup, applyLocalQuiz, enterDemoApp as unlockDemoApp, rebuildUpcomingPlan, recipePlanOf, restartDemoPlan } from "./demoPlan";
import { fitRecipes, type RecipePlanMode } from "./logic/recipePlan";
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
import { settlePlan, addToThisWeek, ateSomethingElse, clearGroceries, doneShopping, froze, planEatingOut, planNewRecipe, putMeal, restoreDay, setEaten, tidyKitchen, toggleGroceryItem, undoOffPlan } from "./kitchen";
import { openSavedLibrary, refreshLibrary } from "./libraryClient";
import { normalizeCustomRecipes, type CustomRecipe } from "./logic/customRecipes";
import { toggleFavoriteMealIds } from "./logic/favorites";
import { keepLivedDays } from "./livedPlan";
import { findSwap, getMeal, mealsForPlan, recentMealIds, setCustomMeals, targetSlot } from "./plan";
import { slotBudget } from "./portions";
import { missedDays } from "./progress";
import { recheckTargets } from "./recheck";
import { emptyState } from "./state";
import { localStorageAdapter } from "./storage/localStorageAdapter";
import type { SyncMark } from "./storage/StorageAdapter";
import { isAppState } from "./storage/validate";
import { changesForSync, changesSince, dropRejectedEntry, fromEntries, hasPendingSync, markSent, merge, mergeTab, shouldPostSync, stable, toEntries, without } from "./sync";
import { sendableChanges } from "./syncSend";
import { isTransientSyncFailure, rateLimitRetryMs, SYNC_RETRY_MS } from "./syncRetry";
import { afterIdle } from "./idle";
import type { Entries } from "./sync";
import { normalizeFoodPrefList } from "./logic/foodPrefs";
import {
  clearFoodPrefPlanPending,
  createFoodPrefPlanRegen,
  createFoodPrefPlanResume,
  readFoodPrefPlanMarker,
  shouldRetryFoodPrefPlan,
  type FoodPrefPlanRegen,
} from "./logic/foodPrefPlan";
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
import type { AppState, DailyLog, Household, Meal, MealSlot, UserProfile } from "./types";
import { swapOutDisliked } from "./dislikedPlan";
import { swappedAway, vote, type TastePrefs, type Vote } from "./logic/taste";
import { nextOpenWeek, replanForTaste } from "./tastePlan";
import { dislikesAt, withSize } from "./household";
import { dinnersToAdopt, setTable, takeView } from "./householdPlan";
import { changeHousehold, fetchHousehold } from "./householdApi";
import type { HouseholdView } from "./householdView";
import { swapOutSlow } from "./quickPlan";
import { mustWipe, wipeDevice } from "./wipeDevice";

/** Swap this one line to change where data is stored. */
const storage = localStorageAdapter;

export type QuizAnswers = Omit<UserProfile, "id" | "startDate" | "createdAt">;

const newPlanId = () => crypto.randomUUID();

const tasteOf = (s: AppState): TastePrefs => ({ taste: s.taste, away: swappedAway(s.plan) });

/** The household size answered in the quiz. */
const householdFrom = (s: AppState, prefs?: PlanBuildPrefs) =>
  prefs?.householdSize ? { household: withSize(s.household, prefs.householdSize), settings: { ...s.settings, householdAsked: true } } : {};

function patchLog(s: AppState, date: string, patch: Partial<DailyLog>): AppState {
  const prev = s.logs[date] ?? { date, stepsDone: false };
  return { ...s, logs: { ...s.logs, [date]: { ...prev, ...patch } } };
}

/** Asks for a newer meal library this often while the app stays open. */
const LIBRARY_EVERY_MS = 6 * 3_600_000;

function useAppStore() {
  const [state, setState] = useState<AppState | null>(null);
  /** Plans are only ids, so nothing opens before the meals are on this device. After the first time they always are. */
  const [libraryReady, setLibraryReady] = useState(false);
  const [today, setToday] = useState("");
  /** Whether the server has been asked about access (or could not be reached). */
  const [checked, setChecked] = useState(false);
  /** True after `/api/access` answered. Offline, a signed-in cookie must not look signed out. */
  const [sessionKnown, setSessionKnown] = useState(false);
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [accountUser, setAccountUser] = useState<string | null>(null);
  /** null until `/api/access` answers. false means this signed-in account has no consent row. */
  const [consented, setConsented] = useState<boolean | null>(null);
  /** false when the stored consent row is for older Terms or Privacy versions. Import asks again. */
  const [currentConsent, setCurrentConsent] = useState<boolean | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncPending, setSyncPending] = useState(false);
  const ref = useRef<AppState>(emptyState());
  /** Meals already offered per "date|slot", so repeated swaps cycle through options. */
  const offered = useRef(new Map<string, Set<string>>());
  /** What the server last said about the household. "not_ready": invitations can't be used yet. */
  const [household, setHouseholdView] = useState<HouseholdView | "not_ready" | null>(null);
  const table = useRef<HouseholdView | null>(null);
  const lookedAt = useRef(0);
  const tasteTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const learnTaste = useRef(() => {});
  const lookAtHousehold = useRef<(always?: boolean) => Promise<HouseholdView | "not_ready" | null>>(async () => null);

  /** What the account can't store yet (its table isn't there). Kept on this device and offered again next time. */
  const held = useRef(new Set<string>());
  const mark = useRef<SyncMark | null>(null);
  const syncing = useRef<Promise<boolean> | null>(null);
  const syncAgain = useRef(false);
  const pendingFoodPrefs = useRef<{ foodDislikes: string[]; foodLikes: string[] } | null>(null);
  /** True only after the latest `/api/sync` call returned 200. */
  const lastSyncOk = useRef(false);
  /** Why the latest sync did not succeed. */
  /** The account still has to agree to the consent page. The server refuses its data until then, so nothing is sent. */
  const awaitingConsent = useRef(false);
  const lastSyncBlock = useRef<"consent" | "offline" | null>(null);
  const timer = useRef(0);
  const retryTimer = useRef(0);
  const syncRetries = useRef(0);
  const rateLimitRetries = useRef(0);
  /** The account whose data has been read since the app was opened. */
  const readFrom = useRef<string | null>(null);

  /** The sample user as it was loaded. */
  const sample = useRef<AppState | null>(null);
  /** What this tab last saw stored on the device. */
  const stored = useRef<Entries>({});
  /** The server refused a sync, so what we believe about who is signed in or paying is out of date. */
  const refused = useRef(false);
  const startAgain = useRef<() => Promise<void>>(async () => {});
  const planRetryTimer = useRef(0);
  const runFoodPrefPlanRef = useRef<(next: { likes: string[]; dislikes: string[] }) => Promise<Failure | null>>(async () => null);
  const foodPrefPlanRef = useRef<FoodPrefPlanRegen | null>(null);
  const resumeFoodPrefPlanRunRef = useRef<(() => Promise<Failure | null>) | null>(null);
  const resumeFoodPrefPlanRef = useRef<() => Promise<Failure | null>>(async () => null);
  if (!foodPrefPlanRef.current) {
    foodPrefPlanRef.current = createFoodPrefPlanRegen(
      (next) => runFoodPrefPlanRef.current(next),
      () => (demoSession.current || filming.current ? null : mark.current?.user ?? null),
    );
    resumeFoodPrefPlanRunRef.current = createFoodPrefPlanResume(
      foodPrefPlanRef.current,
      () => (demoSession.current || filming.current ? null : mark.current?.user ?? null),
    );
  }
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
  /** The account is gone: this page stops saving, and everything on the device goes. */
  const forgetEverything = useCallback(async () => {
    left.current = true;
    mark.current = null;
    window.clearTimeout(timer.current);
    window.clearTimeout(retryTimer.current);
    foodPrefPlanRef.current?.cancel();
    await wipeDevice();
  }, []);
  const show = useCallback((next: AppState) => {
    // Each recipe is sized for this person's targets, whichever device or import it came from.
    const fitted = next.targets ? fitRecipes(next.customRecipes, next.targets) : next.customRecipes;
    const s = fitted?.some((recipe, i) => recipe.portionMultiplier !== next.customRecipes[i].portionMultiplier) ? { ...next, customRecipes: fitted } : next;
    setCustomMeals(s.customRecipes, s.pastRecipes);
    ref.current = s;
    store();
    setState(s);
  }, [store]);

  /**
   * Sends this device's changes to the account and takes in those of other devices. Everything is on the device
   * first, so nothing is lost when this fails: it is tried again after the next change, or when the app
   * is opened or back online.
   */
  const syncNow = useCallback(async (onlyChanges = false, opts?: { keepalive?: boolean }): Promise<boolean> => {
    void onlyChanges;
    if (syncing.current) {
      syncAgain.current = true;
      await syncing.current;
      return lastSyncOk.current;
    }
    lastSyncOk.current = false;
    lastSyncBlock.current = null;
    if (awaitingConsent.current) {
      lastSyncBlock.current = "consent";
      return false;
    }
    const retryLater = (retryAfter?: string | null, rateLimited = false) => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      if (!rateLimited && syncRetries.current >= 3) return;
      const delay = rateLimited ? rateLimitRetryMs(rateLimitRetries.current, retryAfter) : SYNC_RETRY_MS;
      if (rateLimited) rateLimitRetries.current += 1;
      else syncRetries.current += 1;
      window.clearTimeout(retryTimer.current);
      retryTimer.current = window.setTimeout(() => void syncNow(true), delay);
    };
    const run = async () => {
      try {
        for (let round = 0; round < 5; round++) {
          let m = mark.current;
          if (!m || isDemo(ref.current) || filming.current || demoSession.current || isFilming(ref.current)) return;
          const sent = toEntries(ref.current);
          const paid = ref.current.access === "paid";
          const changes = without(sendableChanges(changesForSync(m.saved, ref.current, m.rev, paid)), held.current);
          const pending = Object.keys(changes).length > 0;
          setSyncPending(hasPendingSync(m.saved, ref.current) || pending);
          // Empty batches stay skipped after this session has read the account (one sync per burst).
          // After a reload the marker is restored but the account has not been read yet, so still pull.
          if (!shouldPostSync(pending, readFrom.current, m.user)) {
            lastSyncOk.current = readFrom.current === m.user;
            return;
          }
          if (pending) {
            m = mark.current = { ...m, saved: markSent(m.saved, changes) };
            store();
          }
          const answer = await postSync(m.user, m.rev, changes, opts);
          if (answer && typeof answer === "object" && "badKey" in answer) {
            console.error(`sync skipped invalid entry ${answer.badKey}`);
            mark.current = { ...m, saved: dropRejectedEntry(m.saved, answer.badKey, toEntries(ref.current)) };
            store();
            setSyncPending(hasPendingSync(mark.current.saved, ref.current, held.current));
            continue;
          }
          if (answer === "consent") {
            awaitingConsent.current = true;
            lastSyncBlock.current = "consent";
            return;
          }
          if (answer === "stop") refused.current = true;
          if (isTransientSyncFailure(answer)) {
            lastSyncBlock.current = "offline";
            const later = typeof answer === "object" && answer !== null && "later" in answer ? answer : null;
            retryLater(later?.retryAfter, later?.status === 429);
            return;
          }
          if (typeof answer === "string" || "later" in answer || mark.current !== m || isDemo(ref.current) || filming.current || demoSession.current || isFilming(ref.current)) return;

          const now = toEntries(ref.current);
          for (const key of answer.held ?? []) held.current.add(key);
          const merged = merge(answer.entries, without(m.saved, held.current), sent, now, without(changes, held.current));
          const next = fromEntries(merged.now, ref.current);
          if (!isAppState(next)) {
            retryLater();
            return;
          }
          mark.current = { user: m.user, rev: answer.rev, saved: merged.saved };
          readFrom.current = m.user;
          lastSyncOk.current = true;
          syncRetries.current = 0;
          rateLimitRetries.current = 0;
          const stillPending = hasPendingSync(merged.saved, next, held.current);
          setSyncPending(stillPending);
          if (!stillPending) setLastSyncedAt(new Date().toISOString());
          if (stable(toEntries(next)) === stable(now)) store();
          else show(next);
        }
      } catch {
        // Local state is already saved. Retry on the next change, reconnect, or this delay.
        retryLater();
      }
    };
    const flight = (async () => {
      do {
        syncAgain.current = false;
        await run();
        // Consent 403 already routed to /agree. Do not send a trailing sync.
        if (lastSyncBlock.current === "consent") {
          syncAgain.current = false;
          break;
        }
      } while (syncAgain.current);
      return lastSyncOk.current;
    })().finally(() => {
      syncing.current = null;
    });
    syncing.current = flight;
    return flight;
  }, [show, store]);

  useEffect(() => {
    let asked = 0;
    let retry = 0;
    let gone = false;
    const refresh = async () => {
      if (Date.now() - asked < LIBRARY_EVERY_MS) return;
      asked = Date.now();
      const result = await refreshLibrary();
      if (gone) return;
      if (result === "failed") {
        asked = 0;
        window.clearTimeout(retry);
        retry = window.setTimeout(() => void refresh(), 5000);
        return;
      }
      setLibraryReady(true);
      // Meals may have changed under the plan on screen.
      if (result === "new") setState((now) => (now ? { ...now } : now));
    };
    let stopIdle = () => {};
    if (openSavedLibrary()) {
      setLibraryReady(true);
      stopIdle = afterIdle(() => void refresh(), 3000);
    } else void refresh();
    const again = () => { if (document.visibilityState === "visible") void refresh(); };
    window.addEventListener("online", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      gone = true;
      stopIdle();
      window.clearTimeout(retry);
      window.removeEventListener("online", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, []);

  useEffect(() => {
    if (!libraryReady) return;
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
    let asked = 0;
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
      if (left.current) return;
      asked = Date.now();
      const access = await fetchAccess(mark.current?.user);
      if (mustWipe(access)) {
        // Deleted on another device. Nothing of that account may stay here.
        await forgetEverything();
        window.location.assign("/");
        return;
      }
      if (access) {
        const { user, paid, email } = access;
        setSessionKnown(true);
        setAccountEmail(email ?? null);
        setAccountUser(user ?? null);
        awaitingConsent.current = !!user && access.consented === false;
        setConsented(user ? access.consented === true : null);
        setCurrentConsent(user ? access.currentConsent === true : null);
        // A leftover quiz draft must never greet the next person on a shared phone.
        if (!filming.current && !demoSession.current) reconcileOnboardingDraftOwner(user ?? null);
        if (awaitingConsent.current) {
          setChecked(true);
          return;
        }
        // Subscribers may look at the sample user too, but it must not greet somebody who just subscribed.
        const demoIsOver = paid && isDemo(ref.current) && (first || ref.current.access !== "paid");
        first = false;
        const before = ref.current;
        if (user && (mark.current?.user !== user || demoIsOver)) {
          // Sign-in must never wipe quiz answers already on this device.
          // Pull the account first so a complete saved plan is not overwritten by an empty local copy.
          const local = isPlaceholderProfile(ref.current) ? { ...emptyState(), settings: ref.current.settings } : ref.current;
          const previousMark = mark.current;
          mark.current = { user, rev: 0, saved: {} };
          const pulled = await postSync(user, 0, {});
          if (pulled === "consent") {
            // Leave the marker unset so a later start() pulls the account after /agree.
            mark.current = previousMark;
            setChecked(true);
            return;
          }
          if (pulled && typeof pulled !== "string" && "entries" in pulled) {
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
        const upToDate = user ? await syncNow() : true;
        // Only on what the account really holds, so two phones never each start their own new month.
        if (upToDate && !isDemo(ref.current)) {
          const now = todayKey();
          const next = tidyKitchen(swapOutDisliked(recheckTargets(ref.current, now), now), now);
          if (next !== ref.current) {
            offered.current.clear();
            show(next);
            if (user) await syncNow();
          }
        }
        if (user && paid) {
          if (ref.current.recipePlanUnsent && ref.current.recipePlanMode) {
            const mode = ref.current.recipePlanMode;
            if (await saveRecipePlanMode(mode)) show({ ...ref.current, recipePlanUnsent: ref.current.recipePlanMode !== mode });
          }
          const account = await fetchCustomRecipes();
          if (account) {
            const remote = account.recipes;
            if (account.planMode !== undefined && !ref.current.recipePlanUnsent && account.planMode !== ref.current.recipePlanMode) {
              show({ ...ref.current, recipePlanMode: account.planMode });
            }
            const local = ref.current.customRecipes ?? [];
            const localById = new Map(local.map((recipe) => [recipe.id, recipe]));
            const recipes = normalizeCustomRecipes([
              // A change made here while offline is newer than the account's copy.
              ...remote.map((recipe) => {
                const mine = localById.get(recipe.id);
                if (!mine || Date.parse(mine.updatedAt) <= Date.parse(recipe.updatedAt)) return recipe;
                void saveCustomRecipeRemote({ ...mine, pinned: !!mine.pinned });
                return mine;
              }),
              ...local.filter((recipe) => !remote.some((row) => row.id === recipe.id)),
            ]);
            const merged = ref.current.targets ? fitRecipes(recipes, ref.current.targets) : recipes;
            if (JSON.stringify(merged) !== JSON.stringify(ref.current.customRecipes ?? [])) {
              show({ ...ref.current, customRecipes: merged });
            } else setCustomMeals(merged, ref.current.pastRecipes);
          }
        }
        refused.current = false;
        // A thumb just before the app was closed.
        learnTaste.current();
        if (upToDate) void lookAtHousehold.current();
      }
      setChecked(true); // Offline: keep what the last check said.
      void resumeFoodPrefPlanRef.current();
    };
    startAgain.current = () => start();
    // Local copy is already on screen. Access checks and the first sync wait until after paint.
    let cancelled = false;
    let started = false;
    const kickoff = () => {
      if (cancelled || started) return;
      started = true;
      void start();
    };
    const frame = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(kickoff);
    });
    const stopIdle = afterIdle(kickoff, 700);

    const flushForHide = () => {
      window.clearTimeout(timer.current);
      store();
      foodPrefPlanRef.current?.pause();
      void syncNow(true, { keepalive: true }); // survive reload / the phone putting the app to sleep
    };
    const refresh = () => {
      setToday(todayKey());
      if (document.visibilityState !== "visible") flushForHide();
      else {
        void start();
        void resumeFoodPrefPlanRef.current();
      }
    };
    const onPageHide = () => flushForHide();
    // Coming back to a window that was never hidden. Not on every click into it.
    const onFocus = () => {
      if (document.visibilityState === "visible" && Date.now() - asked > 30_000) refresh();
    };
    const stopWatching = storage.watch((other) => {
      if (filming.current || demoSession.current) return;
      // Signed out or switched accounts in another tab: nothing of the old account may stay here.
      if (mark.current && other?.sync?.user !== mark.current.user) {
        left.current = true;
        mark.current = null;
        foodPrefPlanRef.current?.cancel();
        const marker = readFoodPrefPlanMarker();
        const nextUser = other?.sync?.user;
        if (marker && nextUser && marker.owner !== nextUser) clearFoodPrefPlanPending();
        return window.location.reload();
      }
      if (!other || isDemo(other.state) || isDemo(ref.current)) return;
      const theirs = toEntries(other.state);
      const next = fromEntries(mergeTab(stored.current, theirs, toEntries(ref.current)), ref.current);
      stored.current = theirs;
      if (!isAppState(next)) return;
      ref.current = next;
      setState(next);
    });
    // An installed PWA can stay open overnight: re-read the date when it wakes.
    setToday(todayKey());
    const clock = window.setInterval(() => setToday(todayKey()), 60_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("online", refresh);
    window.addEventListener("focus", onFocus);
    // The back button can bring a page back exactly as it was, with the old account still in memory.
    const revive = () => { if (left.current) window.location.reload(); };
    window.addEventListener("pageshow", revive);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      stopIdle();
      window.clearInterval(clock);
      window.clearTimeout(timer.current);
      window.clearTimeout(retryTimer.current);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("online", refresh);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pageshow", revive);
      stopWatching();
    };
  }, [forgetEverything, libraryReady, show, store, syncNow]);

  /** `newPlan`: meals were planned afresh, so the table has to be set again (see setTable). */
  const update = useCallback((fn: (s: AppState) => AppState, newPlan = false) => {
    const next = fn(ref.current);
    show(newPlan ? setTable(next, table.current ? dinnersToAdopt(table.current) : [], todayKey()) : next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      await syncNow(true);
      if (refused.current) startAgain.current();
    }, 800);
  }, [show, syncNow]);

  /** Signed in with a real account, so changes belong on the server too. */
  const ownAccount = useCallback(() => ref.current.access === "paid" && !demoSession.current && !filming.current, []);
  learnTaste.current = () => {
    if (ref.current.tasteWaiting && !isDemo(ref.current)) update((s) => replanForTaste(s, todayKey()));
  };
  lookAtHousehold.current = async (always = false) => {
    const user = mark.current?.user;
    const s = ref.current;
    if (!user || !ownAccount() || isDemo(s) || isFilming(s) || (!always && !s.household?.invited && !s.sharedDinners)) return null;
    if (!always && Date.now() - lookedAt.current < 5_000) return table.current;
    lookedAt.current = Date.now();
    const view = await fetchHousehold(user);
    if (!view || mark.current?.user !== user || left.current) return view;
    setHouseholdView(view);
    if (view === "not_ready") return view;
    table.current = view;
    const { state: next, done } = takeView(ref.current, view, todayKey());
    if (next !== ref.current) update(() => next);
    // Only once the account has them: until then others keep seeing their own checks.
    if (done.length && (await syncNow(true))) await changeHousehold(user, "checks_done", { seqs: done });
    return view;
  };
  /** How often "Rebuild week" was tapped since the app was opened. */
  const turns = useRef(0);
  const remake = useCallback(async (turn: number): Promise<Failure | null> => {
    const s = ref.current;
    if (!s.profile || !s.targets) return null;
    const recipePlan = { ...recipePlanOf(s, todayKey()), turn };
    if (!ownAccount() || isFilming(s) || isDemo(s)) {
      const made = rebuildUpcomingPlan(s, todayKey(), s.profile, { recipePlan });
      if (typeof made === "string") return made;
      offered.current.clear();
      update(() => made, true);
      return null;
    }
    const made = await fetchPlan(s.profile, s.favoriteMealIds, s.foodDislikes, s.foodLikes, s.customRecipes, recipePlan, tasteOf(s));
    if (typeof made === "string") return made;
    offered.current.clear();
    const now = todayKey();
    update((cur) => settlePlan({
      // The answers are the same, so the calories a check-in or a new cycle has set stay.
      ...cur,
      plan: keepLivedDays(cur.plan, made.plan, now),
      groceryChecks: {},
      recipesChanged: false,
    }, now), true);
    await syncNow(true);
    return null;
  }, [ownAccount, syncNow, update]);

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

      /**
       * Thumbs up or down. The coming weeks are planned again a moment later, off the tap, so it never lags.
       * False when this month has no week left to change: it counts for the next one.
       */
      voteMeal: (mealId: string, value: Vote): boolean => {
        update((s) => ({ ...s, taste: vote(s.taste, mealId, value), tasteWaiting: true }));
        clearTimeout(tasteTimer.current);
        tasteTimer.current = setTimeout(() => learnTaste.current(), 900);
        return nextOpenWeek(ref.current, todayKey()) !== null;
      },

      /** Who eats this person's dinners. Shared meals still to come follow at once. */
      setHousehold: (next: Household | undefined) =>
        update((s) => ({ ...s, household: next, settings: { ...s.settings, householdAsked: true } }), true),

      /** 1 to 4 people. False when that would drop somebody who joined with their own account. */
      setHouseholdSize: (size: number): boolean => {
        const s = ref.current;
        const joined = new Set(Object.keys(s.linked ?? {}));
        const people = [...(s.household?.people ?? [])].sort((a, b) => Number(joined.has(b.id)) - Number(joined.has(a.id)));
        if (size - 1 < people.filter((p) => joined.has(p.id)).length) return false;
        const next = withSize({ ...s.household, people }, size);
        // An open invitation for a plate that is gone stops working.
        const user = mark.current?.user;
        if (user && s.household?.invited) for (const p of people.slice(size - 1)) void changeHousehold(user, "remove", { person: p.id });
        update((cur) => ({ ...cur, household: next, settings: { ...cur.settings, householdAsked: true } }), true);
        return true;
      },

      /** Asks the server about the household now. */
      refreshHousehold: () => lookAtHousehold.current(true),
      /** The same, only when there is a household to ask about. */
      watchHousehold: () => lookAtHousehold.current(),

      /** Anything else about a household: invite, remove, join, leave, share_own, check. */
      changeHousehold: async (action: string, more: object = {}): Promise<{ ok: boolean; data: Record<string, unknown> }> => {
        const user = mark.current?.user;
        if (!user) return { ok: false, data: {} };
        // The others read what the account holds, so it has to be there first.
        if (action === "invite" && !(await syncNow(true))) return { ok: false, data: {} };
        const { status, data } = await changeHousehold(user, action, more);
        if (status !== 200) return { ok: false, data };
        if (action === "invite") update((s) => ({ ...s, household: { ...s.household, people: s.household?.people ?? [], invited: true } }));
        await lookAtHousehold.current(true);
        return { ok: true, data };
      },

      /** Checks something off somebody else's list. On screen at once, taken back when it can't be sent. */
      checkShared: async (who: string, week: number, key: string, checked: boolean): Promise<boolean> => {
        const user = mark.current?.user;
        const view = table.current;
        const list = view?.lists.find((l) => l.who === who);
        if (!user || !view || !list) return false;
        const paint = (on: boolean) => {
          const now = table.current;
          if (!now) return;
          table.current = { ...now, lists: now.lists.map((l) => (l.who !== who ? l : { ...l, weeks: l.weeks.map((w) => (w.week !== week ? w : { ...w, items: w.items.map((i) => (i.key === key ? { ...i, checked: on } : i)) })) })) };
          setHouseholdView(table.current);
        };
        paint(checked);
        const { status } = await changeHousehold(user, "check", { who, plan: list.planId, week, key, checked });
        if (status !== 200) paint(!checked);
        return status === 200;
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
          if (typeof made === "string") return made;
          offered.current.clear();
          update(() => made, true);
          return null;
        }
        // Cold visitors can build a Day-1 preview before paying. The paid API still owns account plans.
        if (ref.current.access !== "paid") {
          const first = !ref.current.profile && !demoSession.current && !filming.current;
          const made = applyLocalQuiz(ref.current, answers, todayKey(), edit && !!ref.current.profile, undefined, prefs);
          if (typeof made === "string") return made;
          offered.current.clear();
          update(() => made, true);
          if (first) countStep("First Plan");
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
          recipePlanOf(ref.current, keep ? now : undefined),
          tasteOf(ref.current),
        );
        if (typeof made === "string") return made;
        offered.current.clear();
        update((s) => settlePlan({
          ...s,
          access: "paid",
          planId: newPlanId(),
          profile,
          targets: made.targets,
          plan: keep ? keepLivedDays(s.plan, made.plan, now) : made.plan,
          logs: isDemo(s) ? {} : s.logs,
          groceryChecks: {},
          cycleNumber: keep ? (s.cycleNumber ?? 1) : 1,
          cycleStartDate: keep ? (s.cycleStartDate || profile.startDate) : profile.startDate,
          foodDislikes: prefs?.foodDislikes ? normalizeFoodPrefList(prefs.foodDislikes) : s.foodDislikes,
          foodLikes: prefs?.foodLikes ? normalizeFoodPrefList(prefs.foodLikes) : s.foodLikes,
          workoutMode: prefs?.workoutMode ? normalizeWorkoutMode(prefs.workoutMode) : s.workoutMode,
          // Approved changes still hold unless the new answers lead to a new target.
          adjustments: keep && s.targets?.calorieTarget === made.targets.calorieTarget ? s.adjustments : [],
          ...householdFrom(s, prefs),
        }, now), true);
        if (!keep) countStep("First Plan");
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
          update(() => made, true);
          return null;
        }
        const made = await fetchPlan(
          profile,
          s.favoriteMealIds,
          prefs?.foodDislikes ? [...prefs.foodDislikes] : s.foodDislikes,
          prefs?.foodLikes ? [...prefs.foodLikes] : s.foodLikes,
          s.customRecipes,
          recipePlanOf(s, now),
          tasteOf(s),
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
          return settlePlan({
            ...next,
            targets: made.targets,
            plan: keepLivedDays(cur.plan, made.plan, now),
          }, now);
        }, true);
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
          update(() => next, true);
          return null;
        }
        const profile = { ...s.profile, startDate: todayKey() };
        const made = await fetchPlan(profile, s.favoriteMealIds, s.foodDislikes, s.foodLikes, s.customRecipes, recipePlanOf(s), tasteOf(s));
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
        }), true);
        return null;
      },

      toggleEaten: (date: string, slot: MealSlot) =>
        update((s) => {
          const meal = s.plan.find((d) => d.date === date)?.meals.find((m) => m.slot === slot);
          return meal ? setEaten(s, date, slot, !meal.eaten) : s;
        }),

      /** Call before a change to a day. What it returns puts the day back, with the food that belonged to it. */
      rememberDay: (date: string): (() => void) => {
        const { plan, stock, offPlan } = ref.current;
        const day = plan.find((d) => d.date === date);
        return () => { if (day) update((s) => restoreDay(s, day, stock, offPlan)); };
      },

      /** "I ate something else": an order, a quick estimate or one of their recipes. The rest of the day is resized. */
      ateSomethingElse: (date: string, slot: MealSlot, what: { orderId: string } | { mealId: string }) =>
        update((s) => ateSomethingElse(s, date, slot, what, { today: todayKey() })),

      /** Puts the planned meal back, with the rest of that day as it was. */
      undoOffPlan: (date: string, slot: MealSlot) => update((s) => undoOffPlan(s, date, slot, todayKey())),

      /** Hides the "Your new targets" card. */
      seenNewTargets: () => update((s) => ({ ...s, settings: { ...s.settings, newTargets: null } })),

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
          foodDislikes: dislikesAt(s, slot),
          foodLikes: s.foodLikes,
          taste: s.taste,
          budgetKcal: s.targets ? slotBudget(day, slot, targetsOn({ targets: s.targets, adjustments: s.adjustments }, date).calorieTarget) : undefined,
        });
        if (!next) return null;
        // An already-seen pick means the cycle restarted.
        offered.current.set(key, seen.has(next.id) ? new Set([planned.mealId, next.id]) : seen.add(next.id));
        update((st) => putMeal(st, date, slot, next.id));
        return next;
      },

      /** Put a chosen swap option on this slot. */
      chooseSwapMeal: (date: string, slot: MealSlot, mealId: string): Meal | null => {
        const s = ref.current;
        const day = s.plan.find((d) => d.date === date);
        const planned = day?.meals.find((m) => m.slot === slot);
        if (!day || !planned || planned.mealId === mealId) return null;
        update((st) => putMeal(st, date, slot, mealId));
        return getMeal(mealId);
      },

      /** Takes every disliked meal out of today and the days ahead. False when there is nothing to swap to. */
      swapOutDisliked: (): boolean => {
        const next = swapOutDisliked(ref.current, todayKey());
        if (next === ref.current) return false;
        update((s) => swapOutDisliked(s, todayKey()));
        return true;
      },

      /** Puts a library meal on the given day. Returns the slot, or null if it is already there. */
      placeMeal: (date: string, mealId: string): MealSlot | null => {
        const day = ref.current.plan.find((d) => d.date === date);
        if (!day || day.meals.some((m) => m.mealId === mealId && !m.fastFoodOrderId)) return null;
        const slot = targetSlot(day, getMeal(mealId));
        update((s) => putMeal(s, date, slot, mealId));
        return slot;
      },

      /** Puts a recipe on the coming week. Its ingredients are on the grocery list from then on. */
      addToThisWeek: (mealId: string): { date: string; slot: MealSlot } | { already: string } | null => {
        const added = addToThisWeek(ref.current, mealId, todayKey());
        if (!added || "already" in added) return added;
        update(() => added.state);
        return { date: added.date, slot: added.slot };
      },

      setFastFood: (date: string, slot: MealSlot, orderId: string | undefined) =>
        update((s) => planEatingOut(s, date, slot, orderId)),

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

      /** Undefined takes the weigh-in back, here and on the account. */
      setWeight: (date: string, weightKg: number | undefined) => update((s) => patchLog(s, date, { weightKg })),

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
      commitOnboarding: async (): Promise<"ok" | "consent" | "offline"> => {
        const synced = await syncNow();
        // Consent 403 and offline failures keep the draft so the quiz can resume after /agree.
        if (synced && !demoSession.current && !filming.current) clearOnboardingDraft();
        if (synced) return "ok";
        return lastSyncBlock.current === "consent" ? "consent" : "offline";
      },

      /** Re-reads /api/access and, once consent exists, pulls the account plan. */
      refreshAccount: async (): Promise<AppState> => {
        await startAgain.current();
        return ref.current;
      },

      /** Marks consent locally so ConsentGate cannot bounce back to /agree during refresh. */
      markConsented: () => {
        awaitingConsent.current = false;
        setConsented(true);
      },

      /** Marks the current Terms and Privacy versions locally after import re-consent. */
      markCurrentConsented: () => {
        awaitingConsent.current = false;
        setConsented(true);
        setCurrentConsent(true);
      },

      /** Push pending local changes now, used after Settings saves. */
      flushSync: async (opts?: { keepalive?: boolean }): Promise<void> => {
        store();
        await syncNow(true, opts);
      },

      /** Write likes/dislikes to the device immediately. Plan regen waits until the user leaves the editor. */
      writeFoodPrefs: (foodDislikes: string[], foodLikes: string[]) => {
        const nextDislikes = normalizeFoodPrefList(foodDislikes);
        const nextLikes = normalizeFoodPrefList(foodLikes);
        pendingFoodPrefs.current = { foodDislikes: nextDislikes, foodLikes: nextLikes };
        show({
          ...ref.current,
          foodDislikes: nextDislikes,
          foodLikes: nextLikes,
        });
        foodPrefPlanRef.current?.schedule({ likes: nextLikes, dislikes: nextDislikes });
      },

      /** Run a pending food-pref plan regen now. Used when leaving Settings in-app. */
      flushFoodPrefPlan: async (): Promise<Failure | null> => {
        return (await foodPrefPlanRef.current?.flush()) ?? null;
      },

      /** Pause a pending pref regen on hide without sending /api/plan. */
      pauseFoodPrefPlan: (): void => {
        foodPrefPlanRef.current?.pause();
      },

      /** If a reload or hide left a pref regen pending, run it once from the local marker. */
      resumeFoodPrefPlan: (): void => {
        void resumeFoodPrefPlanRef.current();
      },

      /** Sends what is still unsaved, then removes everything from this device. Stops when something can't be saved, unless forced. */

      signOut: async (force: boolean): Promise<"done" | "unsaved" | "offline"> => {
        await syncNow(true);
        const m = mark.current;
        if (!force && m && !isDemo(ref.current) && !filming.current && !demoSession.current && !isFilming(ref.current) && Object.keys(without(changesSince(m.saved, toEntries(ref.current)), held.current)).length) return "unsaved";
        if ((await postJson("/api/auth/signout")).status !== 200) return "offline";
        left.current = true;
        mark.current = null;
        foodPrefPlanRef.current?.cancel();
        storage.clear();
        clearOnboardingDraft();
        return "done";
      },

      /** After the account was deleted. */
      forgetDevice: () => forgetEverything(),

      forgiveMissedDays: () =>
        update((s) =>
          missedDays(s.plan, s.logs, todayKey()).reduce((acc, d) => patchLog(acc, d.date, { forgiven: true }), s),
        ),

      restoreLogs: (logs: AppState["logs"]) => update((s) => ({ ...s, logs })),

      /** Checks an item off, which also puts it in the kitchen, or takes that back. */
      toggleGrocery: (weekIndex: number, itemKey: string) =>
        update((s) => toggleGroceryItem(s, weekIndex, itemKey, todayKey())),

      /** Everything checked is at home. Returns how many things that is. */
      doneShopping: (weekIndex: number): number => {
        const { state: next, count } = doneShopping(ref.current, weekIndex, todayKey());
        if (next !== ref.current) update(() => next);
        return count;
      },

      /** "I froze it": the food keeps much longer. */
      freezeFood: (foodKey: string) => update((s) => froze(s, foodKey, todayKey())),

      clearGroceryWeek: (weekIndex: number) => update((s) => clearGroceries(s, weekIndex, todayKey())),

      restoreGroceryChecks: ({ groceryChecks, stock }: Pick<AppState, "groceryChecks" | "stock">) =>
        update((s) => ({ ...s, groceryChecks, stock })),

      updateSettings: (patch: Partial<AppState["settings"]>) =>
        update((s) => ({ ...s, settings: { ...s.settings, ...patch } })),

      /** Heart or unheart a meal. It leads the swaps at once and counts in the next plan; the plan they shopped for stays. */
      toggleFavoriteMeal: (mealId: string) =>
        update((s) => ({ ...s, favoriteMealIds: toggleFavoriteMealIds(s.favoriteMealIds, mealId) })),

      saveFoodPrefs: async (foodDislikes: string[], foodLikes: string[]): Promise<Failure | null> => {
        const nextDislikes = normalizeFoodPrefList(foodDislikes);
        const nextLikes = normalizeFoodPrefList(foodLikes);
        pendingFoodPrefs.current = { foodDislikes: nextDislikes, foodLikes: nextLikes };
        // Persist the picks before the plan request so a reload during /api/plan cannot lose them.
        update((cur) => ({ ...cur, foodDislikes: nextDislikes, foodLikes: nextLikes }));
        show({ ...ref.current, foodDislikes: nextDislikes, foodLikes: nextLikes });
        await syncNow(true);
        if (!foodPrefPlanRef.current?.pending && !foodPrefPlanRef.current?.busy) {
          foodPrefPlanRef.current?.schedule({ likes: nextLikes, dislikes: nextDislikes });
        }
        return foodPrefPlanRef.current?.wait() ?? null;
      },

      updatePlanSettings: async (patch: Partial<Pick<UserProfile, "startWeightKg" | "goalWeightKg" | "pace" | "mealsPerDay" | "dietPreference" | "quickMeals" | "dailyStepTarget" | "activityLevel">>): Promise<Failure | null> => {
        const s = ref.current;
        if (!s.profile) return "offline";
        const profile = { ...s.profile, ...patch };
        const quickTurnedOn = !!patch.quickMeals && !s.profile.quickMeals;
        if (demoSession.current || filming.current || isFilming(s) || isDemo(s) || s.access !== "paid") {
          const made = rebuildUpcomingPlan(s, todayKey(), profile);
          if (typeof made === "string") return made;
          offered.current.clear();
          update(() => (quickTurnedOn ? swapOutSlow(made, todayKey()) : made), true);
          await syncNow(true);
          return null;
        }
        const made = await fetchPlan(profile, s.favoriteMealIds, s.foodDislikes, s.foodLikes, s.customRecipes, recipePlanOf(s, todayKey()), tasteOf(s));
        if (typeof made === "string") return made;
        offered.current.clear();
        const now = todayKey();
        update((cur) => {
          const next = {
            ...cur,
            profile,
            targets: made.targets,
            plan: keepLivedDays(cur.plan, made.plan, now),
            groceryChecks: {},
            adjustments: cur.targets?.calorieTarget === made.targets.calorieTarget ? cur.adjustments : [],
          };
          return quickTurnedOn ? swapOutSlow(next, now) : settlePlan(next, now);
        }, true);
        await syncNow(true);
        return null;
      },

      updateNotifications: (notifications: NotificationPrefs) =>
        update((s) => ({ ...s, settings: { ...s.settings, notifications } })),

      /**
       * Adds or changes a recipe. With My Recipes in the plan, a new one is planned at once, and the answer is its date.
       * `plan: false` leaves that to the caller. A changed one waits for "Rebuild week".
       */
      saveCustomRecipe: async (recipe: CustomRecipe, { plan = true } = {}): Promise<string | null> => {
        let date: string | null = null;
        update((s) => {
          const isNew = !(s.customRecipes ?? []).some((r) => r.id === recipe.id);
          const saved: AppState = {
            ...s,
            customRecipes: normalizeCustomRecipes([recipe, ...(s.customRecipes ?? []).filter((r) => r.id !== recipe.id)]),
            pastRecipes: (s.pastRecipes ?? []).filter((r) => r.id !== recipe.id),
          };
          setCustomMeals(saved.customRecipes, saved.pastRecipes);
          const planned = plan && isNew ? planNewRecipe(saved, recipe.id, todayKey()) : null;
          date = planned?.date ?? null;
          return planned?.state ?? { ...saved, recipesChanged: true };
        });
        if (ownAccount()) void saveCustomRecipeRemote(recipe);
        return date;
      },

      /** Pinned recipes are on the plan every week. */
      toggleRecipePin: (id: string) => {
        const recipe = ref.current.customRecipes?.find((r) => r.id === id);
        if (!recipe) return;
        const { pinned, ...rest } = recipe;
        const next: CustomRecipe = { ...rest, ...(pinned ? {} : { pinned: true }), updatedAt: new Date().toISOString() };
        update((s) => ({ ...s, customRecipes: s.customRecipes.map((r) => (r.id === id ? next : r)), recipesChanged: true }));
        if (ownAccount()) void saveCustomRecipeRemote({ ...next, pinned: !pinned });
      },

      /** Removes a recipe. Meals already eaten keep their place; coming ones get an EasyLean meal instead. */
      deleteCustomRecipe: async (id: string): Promise<void> => {
        update((s) => removeRecipe(s, id, todayKey()));
        if (ownAccount()) void deleteCustomRecipeRemote(id);
      },

      /** "Use My Recipes in my plan". Changing it makes the rest of the plan again. */
      setRecipePlanMode: async (mode: RecipePlanMode): Promise<Failure | null> => {
        const before = { recipePlanMode: ref.current.recipePlanMode, recipePlanUnsent: ref.current.recipePlanUnsent };
        update((s) => ({ ...s, recipePlanMode: mode, recipePlanUnsent: true }));
        const failure = await remake(0);
        if (failure) {
          update((s) => ({ ...s, ...before }));
          return failure;
        }
        if (ownAccount() && (await saveRecipePlanMode(mode))) {
          update((s) => (s.recipePlanMode === mode ? { ...s, recipePlanUnsent: false } : s));
        }
        return null;
      },

      /** Makes today's remaining meals and the days after again. Lived days and logs stay. */
      rebuildWeek: async (): Promise<Failure | null> => remake((turns.current += 1)),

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
    [forgetEverything, ownAccount, remake, show, syncNow, update],
  );
  runFoodPrefPlanRef.current = async (next) => {
    const pending = {
      foodDislikes: normalizeFoodPrefList(next.dislikes),
      foodLikes: normalizeFoodPrefList(next.likes),
    };
    pendingFoodPrefs.current = pending;
    const s = ref.current;
    if (!s.profile || !s.targets) return null;
    if (demoSession.current || filming.current || isFilming(s) || isDemo(s) || s.access !== "paid") {
      const made = rebuildUpcomingPlan(s, todayKey(), s.profile, pending);
      if (typeof made === "string") {
        show(swapOutDisliked({ ...s, ...pending }, todayKey()));
        return made;
      }
      offered.current.clear();
      show(made);
      await syncNow(true);
      return null;
    }
    const nextDislikes = pending.foodDislikes;
    const nextLikes = pending.foodLikes;
    // Persist the picks before the plan request so a reload during /api/plan cannot lose them.
    update((cur) => ({ ...cur, foodDislikes: nextDislikes, foodLikes: nextLikes }));
    show({ ...ref.current, foodDislikes: pending.foodDislikes, foodLikes: pending.foodLikes });
    const made = await fetchPlan(s.profile, s.favoriteMealIds, pending.foodDislikes, pending.foodLikes, s.customRecipes, recipePlanOf(s, todayKey()), tasteOf(s));
    if (typeof made === "string") {
      // No new plan. The meals they just ruled out still have to go.
      update((cur) => swapOutDisliked(cur, todayKey()));
      if (shouldRetryFoodPrefPlan(made) && pendingFoodPrefs.current) {
        const retry = pendingFoodPrefs.current;
        window.clearTimeout(planRetryTimer.current);
        planRetryTimer.current = window.setTimeout(() => {
          foodPrefPlanRef.current?.schedule({ likes: retry.foodLikes, dislikes: retry.foodDislikes });
          void foodPrefPlanRef.current?.flush();
        }, rateLimitRetryMs(rateLimitRetries.current));
        rateLimitRetries.current += 1;
      }
      return made;
    }
    rateLimitRetries.current = 0;
    offered.current.clear();
    const now = todayKey();
    update(() => settlePlan({
      ...ref.current,
      foodDislikes: pending.foodDislikes,
      foodLikes: pending.foodLikes,
      targets: made.targets,
      plan: keepLivedDays(ref.current.plan, made.plan, now),
      groceryChecks: {},
    }, now), true);
    await syncNow(true);
    return null;
  };
  resumeFoodPrefPlanRef.current = async () => {
    const s = ref.current;
    if (!s.profile || !s.targets) return null;
    return (await resumeFoodPrefPlanRunRef.current?.()) ?? null;
  };

  return useMemo(() => ({ state, today, checked, sessionKnown, accountEmail, accountUser, consented, currentConsent, lastSyncedAt, syncPending, household, ...actions }), [state, today, checked, sessionKnown, accountEmail, accountUser, consented, currentConsent, lastSyncedAt, syncPending, household, actions]);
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
