export const FOOD_PREF_AUTOSAVE_MS = 600;

export interface FoodPrefSnapshot {
  dislikes: string[];
  likes: string[];
}

/** Debounce preference writes and flush the latest pending snapshot on demand. */
export function createFoodPrefAutosave(
  save: (next: FoodPrefSnapshot) => void,
  delayMs = FOOD_PREF_AUTOSAVE_MS,
) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: FoodPrefSnapshot | null = null;

  const clear = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  return {
    schedule(next: FoodPrefSnapshot) {
      pending = { dislikes: [...next.dislikes], likes: [...next.likes] };
      clear();
      timer = setTimeout(() => {
        timer = null;
        const snapshot = pending;
        pending = null;
        if (snapshot) save(snapshot);
      }, delayMs);
    },
    flush() {
      if (!pending) {
        clear();
        return;
      }
      const snapshot = pending;
      pending = null;
      clear();
      save(snapshot);
    },
    cancel() {
      pending = null;
      clear();
    },
  };
}
