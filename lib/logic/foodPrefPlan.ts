import type { Failure } from "@/lib/api";
import type { FoodPrefSnapshot } from "./foodPrefAutosave";

export const FOOD_PREF_PLAN_PENDING_KEY = "easylean:food-pref-plan-pending";

export interface FoodPrefPlanMarkerStore {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function markerStore(store?: FoodPrefPlanMarkerStore | null): FoodPrefPlanMarkerStore | null {
  if (store) return store;
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export interface FoodPrefPlanMarker extends FoodPrefSnapshot {
  owner: string;
}

export function markFoodPrefPlanPending(
  next: FoodPrefSnapshot,
  owner: string | null | undefined,
  store?: FoodPrefPlanMarkerStore | null,
): void {
  if (!owner) return;
  const target = markerStore(store);
  if (!target) return;
  target.setItem(
    FOOD_PREF_PLAN_PENDING_KEY,
    JSON.stringify({ owner, likes: [...next.likes], dislikes: [...next.dislikes] }),
  );
}

export function readFoodPrefPlanMarker(store?: FoodPrefPlanMarkerStore | null): FoodPrefPlanMarker | null {
  const target = markerStore(store);
  if (!target) return null;
  try {
    const raw = target.getItem(FOOD_PREF_PLAN_PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { owner?: unknown; likes?: unknown; dislikes?: unknown };
    if (typeof parsed.owner !== "string" || !parsed.owner) {
      target.removeItem(FOOD_PREF_PLAN_PENDING_KEY);
      return null;
    }
    if (!Array.isArray(parsed.likes) || !Array.isArray(parsed.dislikes)) return null;
    if (!parsed.likes.every((item) => typeof item === "string") || !parsed.dislikes.every((item) => typeof item === "string")) {
      return null;
    }
    return { owner: parsed.owner, likes: [...parsed.likes], dislikes: [...parsed.dislikes] };
  } catch {
    return null;
  }
}

export function readFoodPrefPlanPending(
  owner?: string | null,
  store?: FoodPrefPlanMarkerStore | null,
): FoodPrefSnapshot | null {
  const marker = readFoodPrefPlanMarker(store);
  if (!marker) return null;
  if (owner && marker.owner !== owner) return null;
  return { likes: marker.likes, dislikes: marker.dislikes };
}

export function clearFoodPrefPlanPending(store?: FoodPrefPlanMarkerStore | null): void {
  markerStore(store)?.removeItem(FOOD_PREF_PLAN_PENDING_KEY);
}

/** Clear the marker only after a 200 or an answer that trying again would not change. */
export function shouldClearFoodPrefPlanMarker(failure: Failure | null): boolean {
  return failure === null || failure === "limit" || failure === "needs_likes";
}

export interface FoodPrefPlanRegen {
  schedule: (next: FoodPrefSnapshot) => void;
  flush: () => Promise<Failure | null>;
  wait: () => Promise<Failure | null>;
  /** Leave a pending snapshot and marker in place without sending `/api/plan`. */
  pause: () => void;
  cancel: () => void;
  readonly pending: boolean;
  readonly busy: boolean;
}

/**
 * Hold paid plan regen until the user finishes editing.
 * Chip taps only record the latest picks. `/api/plan` runs from flush (leave / Done)
 * or from the guarded resume path after reload or becoming visible.
 * A change during an in-flight request produces exactly one follow-up with the latest picks.
 */
export function createFoodPrefPlanRegen(
  run: (next: FoodPrefSnapshot) => Promise<Failure | null>,
  getOwner: () => string | null = () => null,
): FoodPrefPlanRegen {
  let pending: FoodPrefSnapshot | null = null;
  let inflight: Promise<Failure | null> | null = null;
  let trailing = false;
  let waiters: Array<(failure: Failure | null) => void> = [];

  const snapshotOf = (next: FoodPrefSnapshot): FoodPrefSnapshot => ({
    likes: [...next.likes],
    dislikes: [...next.dislikes],
  });

  const settle = (failure: Failure | null) => {
    const current = waiters;
    waiters = [];
    for (const waiter of current) waiter(failure);
  };

  const start = (): Promise<Failure | null> => {
    inflight = (async () => {
      let failure: Failure | null = null;
      do {
        trailing = false;
        const next = pending;
        pending = null;
        if (!next) break;
        failure = await run(next);
      } while (trailing || pending);
      if (pending) markFoodPrefPlanPending(pending, getOwner());
      else if (shouldClearFoodPrefPlanMarker(failure)) clearFoodPrefPlanPending();
      return failure;
    })().finally(() => {
      inflight = null;
    });
    void inflight.then(settle, () => settle("offline"));
    return inflight;
  };

  const waitFor = (work: Promise<Failure | null>) =>
    new Promise<Failure | null>((resolve) => {
      waiters.push(resolve);
      void work.then(settle, () => settle("offline"));
    });

  return {
    schedule(next) {
      pending = snapshotOf(next);
      markFoodPrefPlanPending(pending, getOwner());
      if (inflight) trailing = true;
    },
    flush() {
      if (inflight) {
        if (pending) trailing = true;
        return waitFor(inflight);
      }
      if (!pending) return Promise.resolve(null);
      return waitFor(start());
    },
    wait() {
      if (inflight) return waitFor(inflight);
      return Promise.resolve(null);
    },
    pause() {
      // Hide keeps the pending snapshot and marker. Resume or leave sends the request.
    },
    cancel() {
      pending = null;
      trailing = false;
    },
    get pending() {
      return pending !== null;
    },
    get busy() {
      return inflight !== null;
    },
  };
}

/**
 * Single resume entry for app load and visibilitychange->visible.
 * A started flag stays set until the run finishes so two callers cannot both fetch.
 */
export function createFoodPrefPlanResume(
  controller: FoodPrefPlanRegen,
  getOwner: () => string | null = () => null,
  readMarker: () => FoodPrefPlanMarker | null = readFoodPrefPlanMarker,
) {
  let started = false;
  return async (): Promise<Failure | null> => {
    if (started || controller.busy) return null;
    const marker = readMarker();
    const owner = getOwner();
    if (!owner) return null;
    if (marker && marker.owner !== owner) {
      clearFoodPrefPlanPending();
      controller.cancel();
      return null;
    }
    if (!marker && !controller.pending) return null;
    started = true;
    try {
      if (!controller.pending && marker) controller.schedule({ likes: marker.likes, dislikes: marker.dislikes });
      return await controller.flush();
    } finally {
      started = false;
    }
  };
}

/** Pref-driven plan regen never shows an error toast. Explicit plan actions still do. */
export function foodPrefPlanFailureToast(_failure: Failure | null): string | null {
  return null;
}

/** Limit is terminal for a pref regen. Offline/429 uses the existing backoff retry. */
export function shouldRetryFoodPrefPlan(failure: Failure | null): boolean {
  return failure === "offline";
}
