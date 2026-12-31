"use client";

import { useApp } from "@/lib/store";

/** After a sign-in, the last person's plan stays hidden until the server says who is here. */
export function OwnerCheckRetry() {
  const { ownerCheckFailed, retryOwnerCheck } = useApp();
  if (!ownerCheckFailed) return null;
  return (
    <div className="fixed inset-x-0 top-[max(1rem,env(safe-area-inset-top))] z-50 flex justify-center px-4">
      <div className="surface-card flex w-full max-w-xl flex-col gap-3 rounded-card p-4">
        <p>Couldn't check who is signed in. Try again.</p>
        <button type="button" className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-line bg-surface px-4 font-semibold text-action" onClick={() => void retryOwnerCheck()}>
          Try again
        </button>
      </div>
    </div>
  );
}
