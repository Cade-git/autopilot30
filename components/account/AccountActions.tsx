"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Sheet, SheetError } from "@/components/ui/Sheet";
import { NO_CONNECTION, useToast } from "@/components/ui/Toast";
import { postJson } from "@/lib/api";
import { useApp } from "@/lib/store";

const row = "flex min-h-[52px] w-full items-center px-4 text-left font-semibold";

/** Both as buttons, or only one of them as a row in a settings card. */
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
  const [error, setError] = useState<string | null>(null);
  const asRow = !showSignOut || !showDelete;

  async function signOut(force = false) {
    setBusy(true);
    setError(null);
    const result = await app.signOut(force);
    if (result === "done") return window.location.assign("/");
    setBusy(false);
    if (result === "unsaved") setUnsaved(true);
    else if (force) setError(NO_CONNECTION);
    else toast(NO_CONNECTION);
  }
  function openDelete() {
    setError(null);
    setAsking(true);
  }
  async function remove() {
    setBusy(true);
    setError(null);
    if ((await postJson("/api/account/delete", { confirm: "DELETE" })).status === 200) {
      await app.forgetDevice();
      return window.location.assign("/");
    }
    setBusy(false);
    setError("Your account wasn't deleted. Please try again.");
  }

  return (
    <>
      {showSignOut && (asRow
        ? <button type="button" disabled={busy} onClick={() => signOut()} className={`${row} text-action`}>Sign out</button>
        : <Button variant="neutral" disabled={busy} onClick={() => signOut()}>Sign out</Button>)}
      {showDelete && (asRow
        ? <button type="button" disabled={busy} onClick={openDelete} className={`${row} text-danger`}>Delete my account</button>
        : <Button variant="amber" disabled={busy} onClick={openDelete}>Delete my account</Button>)}
      {unsaved && (
        <Sheet title="Not everything is saved" onClose={() => setUnsaved(false)}>
          <p className="mb-4 text-muted">Some of what you logged on this device hasn&apos;t reached your account yet. Signing out now would lose it.</p>
          <div className="space-y-2">
            <SheetError>{error}</SheetError>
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
            <SheetError>{error}</SheetError>
            <Button variant="amber" disabled={busy} onClick={remove}>{busy ? "Deleting…" : "Delete everything"}</Button>
            <Button variant="neutral" onClick={() => setAsking(false)}>Keep my account</Button>
          </div>
        </Sheet>
      )}
    </>
  );
}
