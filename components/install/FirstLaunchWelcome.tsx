"use client";

import { useEffect } from "react";
import { useInstall } from "@/components/pwa/InstallProvider";
import { useToast } from "@/components/ui/Toast";
import { useApp } from "@/lib/store";
import { claimPrompt } from "@/lib/ui/promptCoordinator";

/** "You're all set." once, the first time the app is opened from its icon and Today is ready. */
export function FirstLaunchWelcome() {
  const { today } = useApp();
  const { welcomeDue, welcomed } = useInstall();
  const toast = useToast();
  useEffect(() => {
    if (!welcomeDue || !claimPrompt("welcome", today, { welcome: true })) return;
    toast("You’re all set.", undefined, { durationMs: 4000 });
    welcomed();
  }, [toast, today, welcomeDue, welcomed]);
  return null;
}
