import type { Failure } from "@/lib/api";
import type { FoodPrefSnapshot } from "./foodPrefAutosave";

/** Quiet period after the last chip change before `/api/plan` regenerates. */
export const FOOD_PREF_PLAN_REGEN_MS = 1200;

export interface FoodPrefPlanRegen {
  schedule: (next: FoodPrefSnapshot) => void;
  flush: () => Promise<Failure | null>;
  wait: () => Promise<Failure | null>;
  cancel: () => void;
  readonly pending: boolean;
  readonly busy: boolean;
}

/**
 * Debounce paid plan regen after food-pref changes.
 * A change during an in-flight request produces exactly one follow-up with the latest picks.
 */
export function createFoodPrefPlanRegen(
  run: (next: FoodPrefSnapshot) => Promise<Failure | null>,
  delayMs = FOOD_PREF_PLAN_REGEN_MS,
): FoodPrefPlanRegen {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: FoodPrefSnapshot | null = null;
  let inflight: Promise<Failure | null> | null = null;
  let trailing = false;
  let waiters: Array<(failure: Failure | null) => void> = [];

  const snapshotOf = (next: FoodPrefSnapshot): FoodPrefSnapshot => ({
    likes: [...next.likes],
    dislikes: [...next.dislikes],
  });

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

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
      if (inflight) {
        trailing = true;
        return;
      }
      clearTimer();
      timer = setTimeout(() => {
        timer = null;
        start();
      }, delayMs);
    },
    flush() {
      clearTimer();
      if (inflight) {
        if (pending) trailing = true;
        return waitFor(inflight);
      }
      if (!pending) return Promise.resolve(null);
      return waitFor(start());
    },
    wait() {
      if (inflight) return waitFor(inflight);
      if (!pending && timer === null) return Promise.resolve(null);
      return new Promise((resolve) => {
        waiters.push(resolve);
      });
    },
    cancel() {
      pending = null;
      trailing = false;
      clearTimer();
    },
    get pending() {
      return pending !== null || timer !== null;
    },
    get busy() {
      return inflight !== null;
    },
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
