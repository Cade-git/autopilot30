"use client";

import { useState } from "react";
import { readSubscription } from "@/components/account/SubscriptionCard";
import { Button } from "@/components/ui/Button";
import { Sheet, SheetError } from "@/components/ui/Sheet";
import { NO_CONNECTION, useToast } from "@/components/ui/Toast";
import { postJson } from "@/lib/api";
import { SUPPORT_EMAIL } from "@/lib/config";
import { deleteWarning } from "@/lib/subscription";
import { useApp } from "@/lib/store";

const row = "flex min-h-[52px] w-full items-center px-4 text-left font-semibold";

/** Both as buttons, or only one of them as a row in a settings card. */
export function AccountActions({
  showSignOut = true,
  showDelete = true,
}: {
  showSignOut?: boolean;
  showDelete?: boolean;
}) {
  const app = useApp();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  /** Signing out syncs first, so it can take a while. Not `busy`, which deleting sets too. */
  const [leaving, setLeaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** What deleting means for the payments. Null until we know. */
  const [billing, setBilling] = useState<string | null>(null);
  const signOutLabel = leaving ? "Signing out…" : "Sign out";
  const asRow = !showSignOut || !showDelete;

  async function signOut(force = false) {
    setBusy(true);
    setLeaving(true);
    setError(null);
    const result = await app.signOut(force);
    if (result === "done") return window.location.assign("/");
    setBusy(false);
    setLeaving(false);
    if (result === "unsaved") setUnsaved(true);
    else if (force) setError(NO_CONNECTION);
    else toast(NO_CONNECTION);
  }
  function openDelete() {
    setError(null);
    setBilling(null);
    setAsking(true);
    void readSubscription().then((s) => setBilling(deleteWarning(s)));
  }
  async function remove() {
    setBusy(true);
    setError(null);
    const { status, data } = await postJson("/api/account/delete", { confirm: "DELETE" });
    if (status === 200) {
      await app.forgetDevice();
      return window.location.assign("/");
    }
    setBusy(false);
    if (data.error === "subscription_running") return setError(`Your account wasn't deleted, because we can't end your subscription right now. Write to ${SUPPORT_EMAIL}.`);
    setError("Your account wasn't deleted. Please try again.");
  }

  return (
    <>
      {showSignOut && (asRow
        ? <button type="button" disabled={busy} onClick={() => signOut()} className={`${row} text-action`}>{signOutLabel}</button>
        : <Button variant="neutral" disabled={busy} onClick={() => signOut()}>{signOutLabel}</Button>)}
      {showDelete && (asRow
        ? <button type="button" disabled={busy} onClick={openDelete} className={`${row} text-streak-dark`}>Delete my account</button>
        : <Button variant="amber" disabled={busy} onClick={openDelete}>Delete my account</Button>)}
      {unsaved && (
        <Sheet title="Not everything is saved" onClose={() => setUnsaved(false)}>
          <p className="mb-4 text-muted">Some of what you logged on this device hasn&apos;t reached your account yet. Signing out now would lose it.</p>
          <div className="space-y-2">
            <SheetError>{error}</SheetError>
            <Button variant="amber" disabled={busy} onClick={() => signOut(true)}>{leaving ? "Signing out…" : "Sign out anyway"}</Button>
            <Button onClick={() => setUnsaved(false)}>Stay signed in</Button>
          </div>
        </Sheet>
      )}
      {asking && (
        <Sheet title="Delete your account?" onClose={() => setAsking(false)}>
          <p className="mb-4 text-muted">
            This deletes your plan, weigh-ins and everything you logged, on all devices.
            {" "}It can&apos;t be undone.{billing}
          </p>
          <div className="space-y-2">
            <SheetError>{error}</SheetError>
            <Button variant="amber" disabled={busy || billing === null} onClick={remove}>{busy ? "Deleting…" : "Delete everything"}</Button>
            <Button variant="neutral" onClick={() => setAsking(false)}>Keep my account</Button>
          </div>
        </Sheet>
      )}
    </>
  );
}
