"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { claimDevice, clearPersonalKeysForGood, hasKeptCopies, ownerKnown, releaseDevice, waitingForOwner } from "./deviceOwner";
import { stopRemindersHere, thisDeviceEndpoint } from "./pushDevice";
import { hasUnsentRecipes, recipeToDelete, recipeToSend, sendUnsentRecipes, settleRecipes } from "./recipeOutbox";
import { deleteCustomRecipeRemote, fetchAccess, fetchCustomRecipes, fetchDemo, fetchPlan, postJson, postSync, saveCustomRecipeRemote, saveRecipePlanMode } from "./api";
import { countStep } from "./insights/count";
import { forgetInsights } from "./insights/forget";
import type { Failure } from "./api";
import { decide, getCheckIn, targetsOn } from "./checkin";
import { todayKey } from "./dates";
import { isDemo, isFilming } from "./demo";
import { clearOnboardingDraft, reconcileOnboardingDraftOwner } from "./onboardingDraft";
import { hasCompletedQuiz, isPlaceholderProfile } from "./onboardingGate";
import { mergeQuizOnSignIn } from "./quizMerge";
import { removeRecipe } from "./composePlan";
import { applyDemoQuiz, applyFinishSetup, applyLocalQuiz, enterDemoApp as unlockDemoApp, rebuildUpcomingPlan, recipePlanOf } from "./demoPlan";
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
import { settlePlan, addToThisWeek, ateSomethingElse, clearGroceries, doneShopping, froze, keepTicks, planEatingOut, planNewRecipe, putMeal, setEaten, tidyKitchen, toggleGroceryItem, undoChange, undoOffPlan, withoutLines } from "./kitchen";
import { openSavedLibrary, refreshLibrary } from "./libraryClient";
import { askServerNext, forgetShared } from "./savedPages";
import { normalizeCustomRecipes, type CustomRecipe } from "./logic/customRecipes";
import { toggleFavoriteMealIds } from "./logic/favorites";
import { keepLivedDays } from "./livedPlan";
import { getMeal, setCustomMeals, targetSlot } from "./plan";
import { missedDays } from "./progress";
import { recheckTargets } from "./recheck";
import { emptyState } from "./state";
import { localStorageAdapter } from "./storage/localStorageAdapter";
import type { SyncMark } from "./storage/StorageAdapter";
import { isAppState } from "./storage/validate";
import { changesForSync, changesSince, dropRejectedEntry, fromEntries, markSent, merge, mergeTab, shouldPostSync, stable, toEntries, without } from "./sync";
import { dropUnsendable, hasPendingSync, sendableChanges } from "./syncSend";
import { isTransientSyncFailure, rateLimitRetryMs, SYNC_RETRY_MS } from "./syncRetry";
import { afterIdle } from "./idle";
import type { Entries } from "./sync";
import { normalizeFoodPrefList } from "./logic/foodPrefs";
import { planSettingsChange, targetsAfter, withStepGoal } from "./logic/planSettings";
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
import { keepPermitted, withSize } from "./household";
import { dinnersToAdopt, setTable, takeView } from "./householdPlan";
import { changeHousehold, dropInvite, fetchHousehold } from "./householdApi";
import type { HouseholdView } from "./householdView";
import { swapOutSlow } from "./quickPlan";
import { saveOpening } from "./ui/openingPhoto";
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
/** How long the outline stays up before it offers to open the saved plan without an answer from the server. */
const SLOW_MS = 4000;

/** Whether the app was used in this browser, so there is something to open. */
export const usedHere = () => storage.load() !== null || demoSessionActive() || filmingSessionActive() || demoQueryOpen() || filmingQueryOpen();

function useAppStore(unused: boolean) {
  const [state, setState] = useState<AppState | null>(null);
  /**
   * Plans are only ids, so nothing opens before the meals are on this device. After the first time they always are, and
   * then the saved plan opens in the same step (openedHere): this turns true only for meals that had to be downloaded.
   */
  const [libraryReady, setLibraryReady] = useState(false);
  const openedHere = useRef(false);
  const [today, setToday] = useState("");
  /** Whether the server has been asked about access (or could not be reached). */
  const [checked, setChecked] = useState(false);
  /** The saved plan stays hidden until `/api/access` says who is here. Without a connection it opens at once. */
  const [holdingOwner, setHoldingOwner] = useState(false);
  /** That answer is taking long, so the person may open the saved plan without it. */
  const [ownerCheckSlow, setOwnerCheckSlow] = useState(false);
  const openSaved = useRef(() => {});
  /**
   * Why the copy on this device is not on screen. "hold": not known yet whose sign-in this is. "over": nobody is signed in,
   * because the sign-in was ended on another device. The copy stays, marked as that person's, until they or somebody else
   * signs in, and the screens see an empty app.
   */
  const veil = useRef<"hold" | "over" | null>(null);
  const paint = useCallback((next: AppState) => setState(veil.current === "hold" ? null : veil.current === "over" ? emptyState() : next), []);
  /** `/api/access` did not answer while that hold is on, so the person can try again. */
  const [ownerCheckFailed, setOwnerCheckFailed] = useState(false);
  /** True after `/api/access` answered. Offline, a signed-in cookie must not look signed out. */
  const [sessionKnown, setSessionKnown] = useState(false);
  const [accountEmail, setAccountEmail] = useState<string | null>(null);
  const [accountUser, setAccountUser] = useState<string | null>(null);
  /** null until `/api/access` answers. false means this signed-in account has no consent row. */
  const [consented, setConsented] = useState<boolean | null>(null);
  /** false when the stored consent row is for older Terms or Privacy versions. Import asks again. */
  const [currentConsent, setCurrentConsent] = useState<boolean | null>(null);
  const [importConsent, setImportConsent] = useState<boolean | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncPending, setSyncPending] = useState(false);
  const ref = useRef<AppState>(emptyState());
  /** What the server last said about the household. "not_ready": invitations can't be used yet. */
  const [household, setHouseholdView] = useState<HouseholdView | "not_ready" | null>(null);
  const table = useRef<HouseholdView | null>(null);
  const tasteTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const learnTaste = useRef(() => {});
  const lookedAt = useRef({ user: "", at: 0, turn: 0 });
  const lookAtHousehold = useRef<(always?: boolean) => Promise<HouseholdView | "not_ready" | null>>(async () => null);
  /** What others at the table share is for one account. It goes as soon as this page is somebody else's, or nobody's. */
  const forgetTable = useCallback(() => {
    table.current = null;
    lookedAt.current = { user: "", at: 0, turn: lookedAt.current.turn + 1 };
    setHouseholdView(null);
  }, []);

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
  /** The account whose data has been read since the app was opened, or since they came back to it. */
  const readFrom = useRef<string | null>(null);
  /** When the account was last asked what is new. */
  const readAt = useRef(0);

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

  /** Settings says when this device last finished a sync, also after the app was closed. */
  const showMark = useCallback(() => {
    setLastSyncedAt(mark.current?.lastSyncedAt ?? null);
    setSyncPending(!!mark.current && hasPendingSync(mark.current.saved, ref.current, held.current));
  }, []);

  const store = useCallback(() => {
    if (left.current || unused) return;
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
    if (!waitingForOwner()) saveOpening(state, todayKey());
    stored.current = toEntries(ref.current);
  }, [unused]);
  /** The account is gone: this page stops saving, and everything on the device goes. */
  const forgetEverything = useCallback(async () => {
    left.current = true;
    mark.current = null;
    window.clearTimeout(timer.current);
    window.clearTimeout(retryTimer.current);
    foodPrefPlanRef.current?.cancel();
    dropInvite();
    forgetTable();
    forgetInsights();
    await wipeDevice();
  }, [forgetTable]);
  const show = useCallback((next: AppState) => {
    // Each recipe is sized for this person's targets, whichever device or import it came from.
    const fitted = next.targets ? fitRecipes(next.customRecipes, next.targets) : next.customRecipes;
    const s = fitted?.some((recipe, i) => recipe.portionMultiplier !== next.customRecipes[i].portionMultiplier) ? { ...next, customRecipes: fitted } : next;
    setCustomMeals(s.customRecipes, s.pastRecipes);
    ref.current = s;
    store();
    paint(s);
  }, [paint, store]);

  /** A real account's own recipes, which belong on the account too. Never the sample or a filming session. */
  const ownRecipes = useCallback(() => !isDemo(ref.current) && !isFilming(ref.current) && !demoSession.current && !filming.current, []);
  const sendingRecipes = useRef<Promise<void> | null>(null);
  const sendRecipesAgain = useRef(false);
  /**
   * Sends the recipes the account is still missing: saved or deleted here while the upload failed. One run at a
   * time. What fails again stays on the list for the next change, the next open, or coming back online.
   */
  const sendRecipes = useCallback((): Promise<void> => {
    if (sendingRecipes.current) {
      sendRecipesAgain.current = true;
      return sendingRecipes.current;
    }
    if (ref.current.access !== "paid" || !ownRecipes() || !hasUnsentRecipes(ref.current)) return Promise.resolve();
    const user = mark.current?.user;
    const run = (async () => {
      for (let round = 0; round < 3; round++) {
        sendRecipesAgain.current = false;
        const done = await sendUnsentRecipes(ref.current, { save: saveCustomRecipeRemote, remove: deleteCustomRecipeRemote });
        if (left.current || mark.current?.user !== user) return;
        const lists = settleRecipes(ref.current, done);
        const changed = lists.recipesUnsent?.length !== (ref.current.recipesUnsent ?? []).length || lists.recipeDeletesUnsent?.length !== (ref.current.recipeDeletesUnsent ?? []).length;
        if (changed) show({ ...ref.current, ...lists });
        if (!sendRecipesAgain.current) return;
      }
    })()
      .catch(() => undefined)
      .finally(() => {
        sendingRecipes.current = null;
      });
    sendingRecipes.current = run;
    return run;
  }, [ownRecipes, show]);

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
          const known = dropUnsendable(m.saved, sent);
          if (known !== m.saved) {
            m = mark.current = { ...m, saved: known };
            store();
          }
          const paid = ref.current.access === "paid";
          const changes = without(sendableChanges(changesForSync(m.saved, ref.current, m.rev, paid)), held.current);
          const pending = Object.keys(changes).length > 0;
          // Entries the database can't take yet wait on the device. They must not make a finished sync read as "Not yet".
          setSyncPending(hasPendingSync(m.saved, ref.current, held.current) || pending);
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
          readAt.current = Date.now();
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
          const stillPending = hasPendingSync(merged.saved, next, held.current);
          const syncedAt = stillPending ? m.lastSyncedAt : new Date().toISOString();
          mark.current = { user: m.user, rev: answer.rev, saved: merged.saved, ...(syncedAt && { lastSyncedAt: syncedAt }) };
          readFrom.current = m.user;
          lastSyncOk.current = true;
          syncRetries.current = 0;
          rateLimitRetries.current = 0;
          setSyncPending(stillPending);
          setLastSyncedAt(syncedAt ?? null);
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
    if (unused) return;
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
      if (!openedHere.current) setLibraryReady(true);
      // Meals may have changed under the plan on screen.
      if (result === "new") setState((now) => (now ? { ...now } : now));
    };
    let stopIdle = () => {};
    if (openSavedLibrary()) {
      openedHere.current = true;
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
  }, [unused]);

  // After the effect above, in the same pass.
  useEffect(() => {
    if (unused || (!libraryReady && !openedHere.current)) return;
    veil.current = null;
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
      showMark();
    }

    // An account's copy is drawn once the server has said whose sign-in this is. "who": somebody just signed in here, so
    // it may well be another person's, and it waits however long that takes. "check": the sign-in may have been ended
    // from another device. That waits too, but not for a server that can't be reached: then it opens as it does offline.
    let holding: "who" | "check" | null =
      filmingOn || demoSession.current || !mark.current ? null : waitingForOwner() ? "who" : navigator.onLine === false ? null : "check";
    if (holding !== "who") ownerKnown();
    setHoldingOwner(!!holding);
    setOwnerCheckFailed(false);
    /** The server has said who this is, or can't be asked. `over`: nobody, on a phone that holds somebody's copy. */
    const settle = (over: boolean) => {
      if (holding) {
        holding = null;
        ownerKnown();
        window.clearTimeout(slow);
        setHoldingOwner(false);
        setOwnerCheckSlow(false);
        setOwnerCheckFailed(false);
      }
      const now = over ? "over" : null;
      if (veil.current === now) return;
      veil.current = now;
      paint(ref.current);
    };
    const drawUnchecked = () => {
      if (holding === "check") settle(false);
    };
    openSaved.current = drawUnchecked;
    const slow = holding === "check" ? window.setTimeout(() => setOwnerCheckSlow(true), SLOW_MS) : 0;
    if (holding) veil.current = "hold";
    paint(ref.current);

    let first = true;
    let asked = 0;
    let answered = false;
    /** How many times the server is being asked right now. */
    let asking = 0;
    /** Asks who is signed in, then brings this device up to date. */
    const bringUpToDate = async () => {
      answered = false;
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
        paint(ref.current);
        showMark();
      }
      if (left.current) return;
      const begun = Date.now();
      asked = begun;
      const access = await fetchAccess(mark.current?.user);
      if (mustWipe(access)) {
        // Deleted on another device. Nothing of that account may stay here.
        await forgetEverything();
        window.location.assign("/");
        return;
      }
      if (access) {
        answered = true;
        const { user, paid, email } = access;
        setSessionKnown(true);
        setAccountEmail(email ?? null);
        setAccountUser(user ?? null);
        awaitingConsent.current = !!user && access.consented === false;
        setConsented(user ? access.consented === true : null);
        setCurrentConsent(user ? access.currentConsent === true : null);
        setImportConsent(user ? access.importConsent === true : null);
        // A leftover quiz draft must never greet the next person on a shared phone.
        if (!filming.current && !demoSession.current) reconcileOnboardingDraftOwner(user ?? null);
        // The copy on this device is somebody else's: their session ended here without a sign-out. It leaves
        // before anything of it is shown, merged or sent, and this person starts from their own account.
        const theirs = !!mark.current?.user && mark.current.user !== user;
        // Or it is nobody's and holds no quiz, while what this person left unsaved here earlier is waiting.
        const waiting = !mark.current && !hasCompletedQuiz(ref.current) && hasKeptCopies();
        if (user && (theirs || waiting) && !filming.current && !demoSession.current && (theirs || claimDevice(user) === "restored")) {
          window.clearTimeout(timer.current);
          window.clearTimeout(retryTimer.current);
          window.clearTimeout(planRetryTimer.current);
          foodPrefPlanRef.current?.cancel();
          if (theirs) claimDevice(user);
          const mine = storage.load();
          mark.current = mine?.sync?.user === user ? mine.sync : null;
          ref.current = mine?.sync?.user === user ? mine.state : emptyState();
          readFrom.current = null;
          forgetTable();
          held.current.clear();
          sample.current = null;
          stored.current = toEntries(ref.current);
          setCustomMeals(ref.current.customRecipes, ref.current.pastRecipes);
          paint(ref.current);
          showMark();
          // Their reminders name their meals. The browser lets go of them here; only they can tell their account.
          if (theirs) {
            void stopRemindersHere(false);
            void forgetShared();
          }
        }
        const over = !user && !!mark.current && !filming.current && !demoSession.current;
        settle(over); // Whoever this is, what is here now is theirs.
        if (over) {
          forgetTable();
          setChecked(true); // Their copy stays as it is. Nothing may change or send it until they are back.
          return;
        }
        if (awaitingConsent.current) {
          setChecked(true);
          return;
        }
        // Back in the app, online again, or a new day: take in what other devices changed, even with nothing to send.
        // Coming back can fire several events at once. A sync that went out since then has it all already.
        if (user && readAt.current < begun) readFrom.current = null;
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
          readAt.current = Date.now();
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
            if (isAppState(merged)) {
              mark.current = { user, rev: pulled.rev, saved: pulled.entries };
              readFrom.current = user;
              ref.current = merged;
            } else {
              // Never on a screen, and never in place of the good copy here. The next start asks again.
              console.error("The account's saved plan could not be read");
              mark.current = previousMark;
              ref.current = local;
            }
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
          const rechecked = recheckTargets(ref.current, now);
          const swapped = swapOutDisliked(rechecked, now);
          const next = tidyKitchen(keepTicks(ref.current, swapped, now, { rebuilt: swapped !== rechecked }), now);
          if (next !== ref.current) {
            show(next);
            if (user) await syncNow();
          }
        }
        if (user && paid) {
          if (ref.current.recipePlanUnsent && ref.current.recipePlanMode) {
            const mode = ref.current.recipePlanMode;
            if (await saveRecipePlanMode(mode)) show({ ...ref.current, recipePlanUnsent: ref.current.recipePlanMode !== mode });
          }
          // First what the account is still missing from this device, so the list it answers with is complete.
          await sendRecipes();
          const account = await fetchCustomRecipes();
          if (account) {
            // A recipe deleted here that the account hasn't let go of yet must not come back.
            const deleting = new Set(ref.current.recipeDeletesUnsent ?? []);
            const remote = account.recipes.filter((recipe) => !deleting.has(recipe.id));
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
      if (holding && !access && asking > 1) return; // It is being asked again already, and that answer decides.
      if (holding === "who" && !access) {
        // Still not known whose this copy is. Keep it off the screen and ask again.
        setOwnerCheckFailed(true);
        return;
      }
      drawUnchecked(); // The server can't be reached, which is the same as having no connection.
      setChecked(true); // Offline: keep what the last check said.
      void resumeFoodPrefPlanRef.current();
    };
    const start = async () => {
      asking += 1;
      try {
        await bringUpToDate();
      } catch (error) {
        // Whatever went wrong, the copy on this device is good, and no screen may wait for an answer that never comes.
        console.error("The app could not be brought up to date", error);
        if (holding === "who") setOwnerCheckFailed(true);
        else {
          drawUnchecked();
          setChecked(true);
        }
      } finally {
        asking -= 1;
      }
      if (answered && holding) settle(false);
    };
    startAgain.current = start;
    // Usually the answer is there already: a script in <head> asked for it (lib/ui/early.ts). With nothing to wait for, the
    // copy is on screen and the check and the first sync come after paint.
    let cancelled = false;
    let started = false;
    const kickoff = () => {
      if (cancelled || started) return;
      started = true;
      void start();
    };
    if (holding) kickoff();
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
        if (!veil.current) void resumeFoodPrefPlanRef.current();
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
      paint(next);
    });
    // An installed PWA can stay open overnight: re-read the date when it wakes.
    setToday(todayKey());
    let day = todayKey();
    const clock = window.setInterval(() => {
      const now = todayKey();
      setToday(now);
      if (now === day) return;
      day = now;
      // Open past midnight: the new day needs the same catching up as opening the app does.
      if (started && document.visibilityState === "visible") void start();
    }, 60_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", drawUnchecked);
    window.addEventListener("focus", onFocus);
    // The back button can bring a page back exactly as it was, with the old account still in memory.
    const revive = () => { if (left.current) window.location.reload(); };
    window.addEventListener("pageshow", revive);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      stopIdle();
      window.clearInterval(clock);
      window.clearTimeout(slow);
      window.clearTimeout(timer.current);
      window.clearTimeout(retryTimer.current);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", drawUnchecked);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pageshow", revive);
      stopWatching();
    };
  }, [forgetEverything, forgetTable, libraryReady, paint, sendRecipes, show, showMark, store, syncNow]);

  const update = useCallback((fn: (s: AppState) => AppState) => {
    show(fn(ref.current));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      await syncNow(true);
      if (refused.current) startAgain.current();
    }, 800);
  }, [show, syncNow]);

  /** A change to the meals. Everything ticked on the grocery list stays ticked, unless more of it is needed now. */
  const replan = useCallback((fn: (s: AppState) => AppState, rebuilt = false) =>
    update((s) => keepTicks(s, fn(s), todayKey(), { rebuilt })), [update]);

  /** The same when meals were planned afresh, or for other people: the table is set again too (see setTable). */
  const rebuild = useCallback((fn: (s: AppState) => AppState) =>
    replan((s) => setTable(fn(s), table.current ? dinnersToAdopt(table.current) : [], todayKey()), true), [replan]);

  /** Signed in with a real account, so changes belong on the server too. */
  const ownAccount = useCallback(() => ref.current.access === "paid" && !demoSession.current && !filming.current, []);
  /** Asks for a plan. One that arrives after the phone went to another account is not theirs, and is dropped. */
  const askPlan = useCallback(async (...about: Parameters<typeof fetchPlan>): ReturnType<typeof fetchPlan> => {
    const owner = mark.current?.user;
    const made = await fetchPlan(...about);
    return mark.current?.user === owner ? made : "offline";
  }, []);
  /** Plans the coming weeks again after a thumb. What is ticked stays ticked, like after every change to the meals. */
  learnTaste.current = () => {
    // Nothing may change a copy that is hidden or on its way out. A waiting thumb counts the next time the app opens.
    if (ref.current.tasteWaiting && !veil.current && !left.current && !isDemo(ref.current)) replan((s) => replanForTaste(s, todayKey()));
  };
  lookAtHousehold.current = async (always = false) => {
    const user = mark.current?.user;
    const s = ref.current;
    if (!user || veil.current || !ownAccount() || isDemo(s) || isFilming(s) || (!always && !s.household?.invited && !s.sharedDinners)) return null;
    // What is remembered here is for one account.
    if (lookedAt.current.user !== user) {
      table.current = null;
      lookedAt.current = { user, at: 0, turn: lookedAt.current.turn };
    }
    if (!always && Date.now() - lookedAt.current.at < 5_000) return table.current;
    const turn = (lookedAt.current = { user, at: Date.now(), turn: lookedAt.current.turn + 1 }).turn;
    const view = await fetchHousehold(user);
    // Nothing came back: the next look may be right away.
    if (!view && lookedAt.current.turn === turn) lookedAt.current.at = 0;
    if (!view || mark.current?.user !== user || left.current) return view;
    // A newer look or a tap came in between, so this answer is older than what is on screen.
    if (lookedAt.current.turn !== turn) return table.current;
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
      rebuild(() => made);
      return null;
    }
    const made = await askPlan(s.profile, s.favoriteMealIds, s.foodDislikes, s.foodLikes, s.customRecipes, recipePlan, tasteOf(s));
    if (typeof made === "string") return made;
    const now = todayKey();
    rebuild((cur) => settlePlan({
      // The answers are the same, so the calories a check-in or a new cycle has set stay.
      ...cur,
      plan: keepLivedDays(cur.plan, made.plan, now, { diet: s.profile!.dietPreference }, cur.cooked),
      recipesChanged: false,
    }, now));
    void syncNow(true); // the new week is on screen and saved here; sending it may take its time
    return null;
  }, [askPlan, ownAccount, rebuild, syncNow]);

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
        rebuild((s) => ({ ...s, household: keepPermitted(next), settings: { ...s.settings, householdAsked: true } })),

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
        rebuild((cur) => ({ ...cur, household: next, settings: { ...cur.settings, householdAsked: true } }));
        return true;
      },

      /** Ends it for everybody, and forgets who was added. This person's account and plan stay. */
      endHousehold: async (): Promise<boolean> => {
        const user = mark.current?.user;
        const s = ref.current;
        if (user && (s.household?.invited || Object.keys(s.linked ?? {}).length)) {
          const { status } = await changeHousehold(user, "end");
          if (status !== 200) return false;
        }
        lookedAt.current.turn += 1;
        table.current = null;
        setHouseholdView((view) => (view === "not_ready" ? view : null));
        rebuild((cur) => ({ ...cur, household: undefined, linked: undefined, settings: { ...cur.settings, householdAsked: true } }));
        await lookAtHousehold.current(true);
        return true;
      },

      /** Takes somebody off who was added by hand. Everything about them goes. */
      removePerson: async (person: string): Promise<boolean> => {
        const user = mark.current?.user;
        // A link that is still open for this plate has to stop working first.
        if (user && ref.current.household?.invited && (await changeHousehold(user, "remove", { person })).status !== 200) return false;
        rebuild((s) => {
          const people = (s.household?.people ?? []).filter((p) => p.id !== person);
          return { ...s, household: people.length ? { ...s.household, people } : undefined };
        });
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
        lookedAt.current.turn += 1; // an answer still on its way doesn't know about this tap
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
        replan((s) => {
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
          rebuild(() => made);
          return null;
        }
        // Not signed in, on a phone that still holds the copy of an account whose sign-in ended: this quiz is nobody's
        // yet. It must not be filed under that account, or built on top of that person's recipes.
        if (veil.current === "over" && releaseDevice()) {
          mark.current = null;
          readFrom.current = null;
          forgetTable();
          ref.current = emptyState();
          stored.current = toEntries(ref.current);
          setCustomMeals([], []);
          veil.current = null;
          // Their reminders name their meals, and what they shared into the app is theirs too.
          void stopRemindersHere(false);
          void forgetShared();
        }
        // Cold visitors can build a Day-1 preview before paying. The paid API still owns account plans.
        if (ref.current.access !== "paid") {
          const first = !ref.current.profile && !demoSession.current && !filming.current;
          const made = applyLocalQuiz(ref.current, answers, todayKey(), edit && !!ref.current.profile, undefined, prefs);
          if (typeof made === "string") return made;
          rebuild(() => made);
          if (first) void countStep("First Plan");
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
        const made = await askPlan(
          profile,
          ref.current.favoriteMealIds,
          prefs?.foodDislikes ? [...prefs.foodDislikes] : ref.current.foodDislikes,
          prefs?.foodLikes ? [...prefs.foodLikes] : ref.current.foodLikes,
          ref.current.customRecipes,
          recipePlanOf(ref.current, keep ? now : undefined),
          tasteOf(ref.current),
        );
        if (typeof made === "string") return made;
        rebuild((s) => settlePlan({
          ...s,
          access: "paid",
          planId: newPlanId(),
          profile,
          targets: made.targets,
          plan: keep ? keepLivedDays(s.plan, made.plan, now, { diet: profile.dietPreference, foodDislikes: prefs?.foodDislikes }, s.cooked) : made.plan,
          logs: isDemo(s) ? {} : s.logs,
          // A new 30 days starts its lists from nothing.
          ...(keep ? {} : { groceryChecks: {}, stock: withoutLines(s.stock) }),
          cycleNumber: keep ? (s.cycleNumber ?? 1) : 1,
          cycleStartDate: keep ? (s.cycleStartDate || profile.startDate) : profile.startDate,
          foodDislikes: prefs?.foodDislikes ? normalizeFoodPrefList(prefs.foodDislikes) : s.foodDislikes,
          foodLikes: prefs?.foodLikes ? normalizeFoodPrefList(prefs.foodLikes) : s.foodLikes,
          workoutMode: prefs?.workoutMode ? normalizeWorkoutMode(prefs.workoutMode) : s.workoutMode,
          // Approved changes still hold unless the new answers lead to a new target.
          adjustments: keep && s.targets?.calorieTarget === made.targets.calorieTarget ? s.adjustments : [],
          ...householdFrom(s, prefs),
        }, now));
        if (!keep) void countStep("First Plan");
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
          rebuild(() => made);
          return null;
        }
        const made = await askPlan(
          profile,
          s.favoriteMealIds,
          prefs?.foodDislikes ? [...prefs.foodDislikes] : s.foodDislikes,
          prefs?.foodLikes ? [...prefs.foodLikes] : s.foodLikes,
          s.customRecipes,
          recipePlanOf(s, now),
          tasteOf(s),
        );
        if (typeof made === "string") return made;
        rebuild((cur) => {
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
            plan: keepLivedDays(cur.plan, made.plan, now, { diet: profile.dietPreference, foodDislikes: prefs?.foodDislikes }, cur.cooked),
          }, now);
        });
        await syncNow(true);
        return null;
      },

      toggleEaten: (date: string, slot: MealSlot) =>
        update((s) => {
          const meal = s.plan.find((d) => d.date === date)?.meals.find((m) => m.slot === slot);
          return meal ? setEaten(s, date, slot, !meal.eaten) : s;
        }),

      /** Call before a change to a day. What it returns puts the day back, with the food that belonged to it. */
      rememberDay: (date: string): (() => void) => {
        const before = ref.current;
        // The change is made right after this call, in the same tap.
        let after = before;
        queueMicrotask(() => { after = ref.current; });
        return () => update((s) => undoChange(s, before, after, date));
      },

      /** "I ate something else": an order, a quick estimate or one of their recipes. The rest of the day is resized. */
      ateSomethingElse: (date: string, slot: MealSlot, what: { orderId: string } | { mealId: string }) =>
        replan((s) => ateSomethingElse(s, date, slot, what, { today: todayKey() })),

      /** Puts the planned meal back, with the rest of that day as it was. */
      undoOffPlan: (date: string, slot: MealSlot) => replan((s) => undoOffPlan(s, date, slot, todayKey())),

      /** Hides the "Your new targets" card. */
      seenNewTargets: () => update((s) => ({ ...s, settings: { ...s.settings, newTargets: null } })),

      /** Put a chosen swap option on this slot. */
      chooseSwapMeal: (date: string, slot: MealSlot, mealId: string): Meal | null => {
        const s = ref.current;
        const day = s.plan.find((d) => d.date === date);
        const planned = day?.meals.find((m) => m.slot === slot);
        if (!day || !planned || planned.mealId === mealId) return null;
        replan((st) => putMeal(st, date, slot, mealId));
        return getMeal(mealId);
      },

      /** Takes every disliked meal out of today and the days ahead. False when there is nothing to swap to. */
      swapOutDisliked: (): boolean => {
        const next = swapOutDisliked(ref.current, todayKey());
        if (next === ref.current) return false;
        replan((s) => swapOutDisliked(s, todayKey()), true);
        return true;
      },

      /** Puts a library meal on the given day. Returns the slot, or null if it is already there. */
      placeMeal: (date: string, mealId: string): MealSlot | null => {
        const day = ref.current.plan.find((d) => d.date === date);
        if (!day || day.meals.some((m) => m.mealId === mealId && !m.fastFoodOrderId)) return null;
        const slot = targetSlot(day, getMeal(mealId));
        replan((s) => putMeal(s, date, slot, mealId));
        return slot;
      },

      /** Puts a recipe on the coming week. Its ingredients are on the grocery list from then on. */
      addToThisWeek: (mealId: string): { date: string; slot: MealSlot } | { already: string } | null => {
        const added = addToThisWeek(ref.current, mealId, todayKey());
        if (!added || "already" in added) return added;
        replan(() => added.state);
        return { date: added.date, slot: added.slot };
      },

      setFastFood: (date: string, slot: MealSlot, orderId: string | undefined) =>
        replan((s) => planEatingOut(s, date, slot, orderId)),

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

      /** After a sign-in, asks `/api/access` again without drawing the copy that is still hidden. */
      retryOwnerCheck: async (): Promise<void> => {
        setOwnerCheckFailed(false);
        await startAgain.current();
      },

      /** Opens the saved plan as it opens offline, for somebody whose connection is too slow to wait for. */
      openSavedPlan: (): void => openSaved.current(),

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
        setImportConsent(true);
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
        await sendRecipes();
        const m = mark.current;
        const real = !isDemo(ref.current) && !filming.current && !demoSession.current && !isFilming(ref.current);
        // A recipe the account doesn't have yet exists nowhere else, just like an unsaved log.
        if (!force && m && real && (Object.keys(without(changesSince(m.saved, toEntries(ref.current)), held.current)).length || (ref.current.access === "paid" && hasUnsentRecipes(ref.current)))) return "unsaved";
        // In the same request that ends the sign-in, the account forgets this device, so reminders that name this
        // person's meals stop arriving here. Only once that worked does the browser let go of its side.
        const endpoint = real ? await thisDeviceEndpoint() : null;
        if ((await postJson("/api/auth/signout", endpoint ? { endpoint } : {})).status !== 200) return "offline";
        if (real) await stopRemindersHere(false);
        await askServerNext();
        await forgetShared();
        left.current = true;
        mark.current = null;
        foodPrefPlanRef.current?.cancel();
        storage.clear();
        clearOnboardingDraft();
        dropInvite();
        clearPersonalKeysForGood();
        forgetInsights();
        forgetTable();
        return "done";
      },

      /** Somebody else has signed in on this page and their own copy is in place: this page must not save over it. */
      stopSaving: (): void => {
        left.current = true;
        mark.current = null;
        window.clearTimeout(timer.current);
        window.clearTimeout(retryTimer.current);
        foodPrefPlanRef.current?.cancel();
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
        // Meals are rebuilt, and grocery ticks gone through, only when something they depend on changed.
        const change = planSettingsChange(s.profile, s.targets?.stepTarget ?? 0, patch);
        if (change === "none") return null;
        if (change === "steps") {
          update((cur) => withStepGoal(cur, patch.dailyStepTarget!));
          void syncNow(true);
          return null;
        }
        const profile = { ...s.profile, ...patch };
        const quickTurnedOn = !!patch.quickMeals && !s.profile.quickMeals;
        if (demoSession.current || filming.current || isFilming(s) || isDemo(s) || s.access !== "paid") {
          const made = rebuildUpcomingPlan(s, todayKey(), profile);
          if (typeof made === "string") return made;
          rebuild(() => (quickTurnedOn ? swapOutSlow(made, todayKey()) : made));
          void syncNow(true);
          return null;
        }
        const made = await askPlan(profile, s.favoriteMealIds, s.foodDislikes, s.foodLikes, s.customRecipes, recipePlanOf(s, todayKey()), tasteOf(s));
        if (typeof made === "string") return made;
        const now = todayKey();
        rebuild((cur) => {
          const targets = targetsAfter(s.profile!, profile, cur.targets, made.targets);
          const next = {
            ...cur,
            profile,
            targets,
            plan: keepLivedDays(cur.plan, made.plan, now, { diet: profile.dietPreference }, cur.cooked),
            adjustments: cur.targets?.calorieTarget === targets.calorieTarget ? cur.adjustments : [],
          };
          return quickTurnedOn ? swapOutSlow(next, now) : settlePlan(next, now);
        });
        void syncNow(true);
        return null;
      },

      /**
       * Adds or changes a recipe. With My Recipes in the plan, a new one is planned at once, and the answer is its date.
       * `plan: false` leaves that to the caller. A changed one waits for "Rebuild week".
       */
      saveCustomRecipe: async (recipe: CustomRecipe, { plan = true } = {}): Promise<string | null> => {
        let date: string | null = null;
        replan((s) => {
          const isNew = !(s.customRecipes ?? []).some((r) => r.id === recipe.id);
          const saved: AppState = {
            ...s,
            customRecipes: normalizeCustomRecipes([recipe, ...(s.customRecipes ?? []).filter((r) => r.id !== recipe.id)]),
            pastRecipes: (s.pastRecipes ?? []).filter((r) => r.id !== recipe.id),
          };
          setCustomMeals(saved.customRecipes, saved.pastRecipes);
          const planned = plan && isNew ? planNewRecipe(saved, recipe.id, todayKey()) : null;
          date = planned?.date ?? null;
          const next = planned?.state ?? { ...saved, recipesChanged: true };
          // On the list until the account has it, so a failed upload is sent again and sign-out knows about it.
          return ownRecipes() ? { ...next, ...recipeToSend(next, recipe.id) } : next;
        });
        void sendRecipes();
        return date;
      },

      /** Pinned recipes are on the plan every week. */
      toggleRecipePin: (id: string) => {
        const recipe = ref.current.customRecipes?.find((r) => r.id === id);
        if (!recipe) return;
        const { pinned, ...rest } = recipe;
        const next: CustomRecipe = { ...rest, ...(pinned ? {} : { pinned: true }), updatedAt: new Date().toISOString() };
        update((s) => ({ ...s, customRecipes: s.customRecipes.map((r) => (r.id === id ? next : r)), recipesChanged: true, ...(ownRecipes() ? recipeToSend(s, id) : {}) }));
        void sendRecipes();
      },

      /** Removes a recipe. Meals already eaten keep their place; coming ones get an EasyLean meal instead. */
      deleteCustomRecipe: async (id: string): Promise<void> => {
        replan((s) => {
          const next = removeRecipe(s, id, todayKey());
          return ownRecipes() ? { ...next, ...recipeToDelete(next, id) } : next;
        });
        void sendRecipes();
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
        const next = createQuickDemoState(todayKey());
        ref.current = next;
        stored.current = toEntries(next);
        saveDemoState(next);
        setState(next);
        setToday(todayKey());
        setChecked(true);
      },
    }),
    [askPlan, forgetEverything, forgetTable, ownAccount, rebuild, remake, replan, show, syncNow, update],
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
        show(keepTicks(s, swapOutDisliked({ ...s, ...pending }, todayKey()), todayKey(), { rebuilt: true }));
        return made;
      }
      show(keepTicks(s, made, todayKey(), { rebuilt: true }));
      await syncNow(true);
      return null;
    }
    const nextDislikes = pending.foodDislikes;
    const nextLikes = pending.foodLikes;
    // Persist the picks before the plan request so a reload during /api/plan cannot lose them.
    update((cur) => ({ ...cur, foodDislikes: nextDislikes, foodLikes: nextLikes }));
    show({ ...ref.current, foodDislikes: pending.foodDislikes, foodLikes: pending.foodLikes });
    const owner = mark.current?.user;
    const made = await fetchPlan(s.profile, s.favoriteMealIds, pending.foodDislikes, pending.foodLikes, s.customRecipes, recipePlanOf(s, todayKey()), tasteOf(s));
    if (mark.current?.user !== owner) return null; // The phone went to another account meanwhile.
    if (typeof made === "string") {
      // No new plan. The meals they just ruled out still have to go.
      replan((cur) => swapOutDisliked(cur, todayKey()), true);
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
    const now = todayKey();
    rebuild(() => settlePlan({
      ...ref.current,
      foodDislikes: pending.foodDislikes,
      foodLikes: pending.foodLikes,
      plan: keepLivedDays(ref.current.plan, made.plan, now, { diet: s.profile!.dietPreference, foodDislikes: pending.foodDislikes }, ref.current.cooked),
    }, now));
    await syncNow(true);
    return null;
  };
  resumeFoodPrefPlanRef.current = async () => {
    const s = ref.current;
    if (!s.profile || !s.targets) return null;
    return (await resumeFoodPrefPlanRunRef.current?.()) ?? null;
  };

  const app = useMemo(() => ({ state, today, checked, sessionKnown, accountEmail, accountUser, consented, currentConsent, importConsent, household, holdingOwner, ownerCheckFailed, ownerCheckSlow, ...actions }), [state, today, checked, sessionKnown, accountEmail, accountUser, consented, currentConsent, importConsent, household, holdingOwner, ownerCheckFailed, ownerCheckSlow, actions]);
  const syncStatus = useMemo(() => ({ lastSyncedAt, syncPending }), [lastSyncedAt, syncPending]);
  return { app, syncStatus };
}

type AppStore = ReturnType<typeof useAppStore>["app"];
const AppContext = createContext<AppStore | null>(null);
/** Changes twice after every tap. On its own, so only the line in Settings that shows it is drawn again. */
const SyncStatusContext = createContext<{ lastSyncedAt: string | null; syncPending: boolean }>({ lastSyncedAt: null, syncPending: false });
export const useSyncStatus = () => useContext(SyncStatusContext);

/** `unused`: nothing of the app is needed yet, so the meal library isn't downloaded and nothing is loaded or saved. */
export function AppProvider({ children, unused = false }: { children: ReactNode; unused?: boolean }) {
  const { app, syncStatus } = useAppStore(unused);
  return (
    <AppContext.Provider value={app}>
      <SyncStatusContext.Provider value={syncStatus}>{children}</SyncStatusContext.Provider>
    </AppContext.Provider>
  );
}

/** `state` is null until saved data has loaded. */
export function useApp(): AppStore {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
