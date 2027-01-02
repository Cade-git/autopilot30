"use client";

import { usePathname } from "next/navigation";
import { useApp } from "@/lib/store";

/** Where the saved plan opens. On the sign-in page there is nothing to open. */
const OPENS_PLAN = /^\/(?:today|meals|groceries|progress|settings|household)(?:\/|$)/;

/**
 * While the saved plan waits for the server to say who is signed in: a way to ask again after a sign-in that got no
 * answer, and on a slow connection a way to open the plan without one.
 */
export function OwnerCheckRetry() {
  const { ownerCheckFailed, ownerCheckSlow, retryOwnerCheck, openSavedPlan } = useApp();
  const pathname = usePathname() ?? "";
  if (!ownerCheckFailed && !(ownerCheckSlow && OPENS_PLAN.test(pathname))) return null;
  return (
    <div className="fixed inset-x-0 top-[max(1rem,env(safe-area-inset-top))] z-50 flex justify-center px-4" role="status">
      <div className="surface-card flex w-full max-w-xl flex-col gap-3 rounded-card p-4">
        <p>{ownerCheckFailed ? "Couldn't check who is signed in. Try again." : "Your connection is slow."}</p>
        <button type="button" className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-line bg-surface px-4 font-semibold text-action" onClick={() => (ownerCheckFailed ? void retryOwnerCheck() : openSavedPlan())}>
          {ownerCheckFailed ? "Try again" : "Open my saved plan"}
        </button>
      </div>
    </div>
  );
}
