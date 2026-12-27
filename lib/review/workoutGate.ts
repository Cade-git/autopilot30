/** Tracks whether a guided workout overlay is on screen, so the review prompt stays hidden. */
let active = 0;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

export function beginGuidedWorkout(): void {
  active += 1;
  notify();
}

export function endGuidedWorkout(): void {
  active = Math.max(0, active - 1);
  notify();
}

export function guidedWorkoutActive(): boolean {
  return active > 0;
}

export function subscribeGuidedWorkout(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
