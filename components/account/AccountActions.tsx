"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { NO_CONNECTION, useToast } from "@/components/ui/Toast";
import { postJson } from "@/lib/api";
import { useApp } from "@/lib/store";

export function AccountActions({
  subscribed,
  showSignOut = true,
  showDelete = true,
}: {
  subscribed: boolean;
  showSignOut?: boolean;
  showDelete?: boolean;
}) {
  const app = useApp();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [unsaved, setUnsaved] = useState(false);

  async function signOut(force = false) {
    setBusy(true);
    const result = await app.signOut(force);
    if (result === "done") return window.location.assign("/");
    setBusy(false);
    if (result === "unsaved") setUnsaved(true);
    else toast(NO_CONNECTION);
  }
  async function remove() {
    setBusy(true);
    if ((await postJson("/api/account/delete", { confirm: "DELETE" })).status === 200) {
      await app.forgetDevice();
      return window.location.assign("/");
    }
    setBusy(false);
    toast("Your account wasn't deleted. Please try again.");
  }

  return (
    <>
      {showSignOut && <Button variant="neutral" disabled={busy} onClick={() => signOut()}>Sign out</Button>}
      {showDelete && (
        showSignOut ? (
          <Button variant="amber" disabled={busy} onClick={() => setAsking(true)}>Delete my account</Button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => setAsking(true)}
            className="flex min-h-[52px] w-full items-center px-4 text-left font-semibold text-[#ff3b30]"
          >
            Delete Account
          </button>
        )
      )}
      {unsaved && (
        <Sheet title="Not everything is saved" onClose={() => setUnsaved(false)}>
          <p className="mb-4 text-muted">Some of what you logged on this device hasn&apos;t reached your account yet. Signing out now would lose it.</p>
          <div className="space-y-2">
            <Button onClick={() => setUnsaved(false)}>Stay signed in</Button>
            <Button variant="amber" disabled={busy} onClick={() => signOut(true)}>Sign out anyway</Button>
          </div>
        </Sheet>
      )}
      {asking && (
        <Sheet title="Delete your account?" onClose={() => setAsking(false)}>
          <p className="mb-4 text-muted">
            This deletes your plan, weigh-ins and everything you logged, on all devices.
            {subscribed && " Your subscription ends now, and the time you've paid for is lost."} It can&apos;t be undone.
          </p>
          <div className="space-y-2">
            <Button variant="amber" disabled={busy} onClick={remove}>{busy ? "Deleting…" : "Delete everything"}</Button>
            <Button variant="neutral" onClick={() => setAsking(false)}>Keep my account</Button>
          </div>
        </Sheet>
      )}
    </>
  );
}
