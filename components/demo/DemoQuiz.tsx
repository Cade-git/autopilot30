"use client";

import { useEffect } from "react";
import { Skeleton } from "@/components/layout/AppScreen";
import { Onboarding } from "@/components/onboarding/Onboarding";
import { useApp } from "@/lib/store";

/** Starts or resumes the hidden quiz demo, then shows the same onboarding questions. */
export function DemoQuiz({ reset = false, edit = false }: { reset?: boolean; edit?: boolean }) {
  const { state, resetDemoSession } = useApp();

  useEffect(() => {
    if (reset) resetDemoSession();
  }, [reset, resetDemoSession]);

  if (!state) return <Skeleton />;
  return <Onboarding demo edit={edit} />;
}
