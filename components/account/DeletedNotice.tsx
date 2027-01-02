"use client";

import { useEffect } from "react";
import { useToast } from "@/components/ui/Toast";
import { takeDeletedNotice } from "@/lib/deletedNotice";

/** Says why the app is empty, on the page every device lands on after its account was deleted. */
export function DeletedNotice() {
  const toast = useToast();
  useEffect(() => {
    try {
      if (takeDeletedNotice(window.sessionStorage)) toast("Your account was deleted", { actionLabel: "OK", onAction: () => {} }, { durationMs: 15_000 });
    } catch {
      // Storage is blocked.
    }
  }, [toast]);
  return null;
}
