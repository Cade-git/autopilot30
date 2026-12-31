/**
 * When a meal is marked eaten, the next meal's button appears exactly where the last one was. A second tap that
 * lands there within this window was meant for the meal that just left, not for the one that took its place.
 */
export const SAME_SPOT_MS = 500;

/**
 * Tells a deliberate "mark eaten" from the tail of a double tap. The first tap always counts, so nothing feels
 * slower. Taking a mark back is never held up.
 */
export function createSameSpotGuard(now: () => number = Date.now) {
  let last: { id: string; at: number } | null = null;
  return {
    /** True when the tap should count. `marking`: it would mark the meal eaten. */
    tap(id: string, marking: boolean): boolean {
      const at = now();
      // Taking a mark back also moves another meal's button into this spot, so it starts the window too.
      if (!marking) {
        last = { id, at };
        return true;
      }
      if (last && last.id !== id && at - last.at < SAME_SPOT_MS) return false;
      last = { id, at };
      return true;
    },
  };
}
