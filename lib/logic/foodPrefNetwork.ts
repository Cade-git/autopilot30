import { createFoodPrefAutosave, FOOD_PREF_AUTOSAVE_MS, type FoodPrefSnapshot } from "./foodPrefAutosave";

/** Run at most one task at a time. Extra calls during a run produce one trailing run. */
export function createSingleFlight(run: () => Promise<void>) {
  let inflight: Promise<void> | null = null;
  let trailing = false;

  const start = () => {
    inflight = (async () => {
      do {
        trailing = false;
        await run();
      } while (trailing);
    })().finally(() => {
      inflight = null;
    });
    return inflight;
  };

  return {
    run() {
      if (inflight) {
        trailing = true;
        return inflight;
      }
      return start();
    },
    get busy() {
      return inflight !== null;
    },
  };
}

/**
 * Local writes happen on every tap. Plan rebuild and sync wait for a quiet period,
 * then run once. A second burst during that work produces one trailing rebuild.
 */
export function createFoodPrefNetworkQueue(hooks: {
  writeLocal: (next: FoodPrefSnapshot) => void;
  rebuildPlan: (next: FoodPrefSnapshot) => Promise<void>;
  sync: () => Promise<void>;
  delayMs?: number;
}) {
  let latest: FoodPrefSnapshot | null = null;
  const network = createSingleFlight(async () => {
    if (!latest) return;
    const snapshot = latest;
    await hooks.rebuildPlan(snapshot);
    await hooks.sync();
  });
  const autosave = createFoodPrefAutosave((next) => {
    latest = next;
    void network.run();
  }, hooks.delayMs ?? FOOD_PREF_AUTOSAVE_MS);

  return {
    tap(next: FoodPrefSnapshot) {
      hooks.writeLocal(next);
      latest = next;
      autosave.schedule(next);
    },
    flush() {
      autosave.flush();
      return network.run();
    },
  };
}
