"use client";

import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { isDemo, isFilming } from "./demo";
import { demoSessionActive } from "./demoSession";
import { filmingSessionActive } from "./filming";
import { guidedWorkoutActive, subscribeGuidedWorkout } from "./review/workoutGate";
import { buildTodayShareData, isTodayShareHidden, type TodayShareData } from "./shareCard";
import { useApp } from "./store";

/** Today's share-card payload plus whether the Share control should stay hidden. */
export function useTodayShareData(): { data: TodayShareData | null; isShareHidden: boolean } {
  const app = useApp();
  const pathname = usePathname() ?? "";
  const [workoutActive, setWorkoutActive] = useState(false);

  useEffect(() => {
    const sync = () => setWorkoutActive(guidedWorkoutActive());
    sync();
    return subscribeGuidedWorkout(sync);
  }, []);

  const demo =
    (typeof window !== "undefined" && demoSessionActive()) || isDemo(app.state) || app.state?.access === "demo";
  const filming = (typeof window !== "undefined" && filmingSessionActive()) || isFilming(app.state);
  const onboarding = pathname === "/onboarding" || pathname.startsWith("/onboarding/");

  const isShareHidden = isTodayShareHidden({
    pathname,
    demo,
    filming,
    onboarding,
    workoutActive,
  });

  const data = useMemo(() => {
    if (!app.state?.profile || !app.state.targets || !app.today) return null;
    return buildTodayShareData(app.state, app.today);
  }, [app.state, app.today]);

  return { data, isShareHidden };
}
