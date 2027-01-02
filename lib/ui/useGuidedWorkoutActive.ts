"use client";

import { useEffect, useState } from "react";
import { guidedWorkoutActive, subscribeGuidedWorkout } from "../review/workoutGate";

/** True while a guided workout is running. */
export function useGuidedWorkoutActive(): boolean {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const sync = () => setActive(guidedWorkoutActive());
    sync();
    return subscribeGuidedWorkout(sync);
  }, []);
  return active;
}
