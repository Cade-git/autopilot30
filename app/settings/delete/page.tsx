"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SettingsSubpage } from "@/components/settings/SettingsSubpage";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { NO_CONNECTION, useToast } from "@/components/ui/Toast";
import { SUPPORT_EMAIL } from "@/lib/config";
import { isPaywallEnabled } from "@/lib/flags";
import { DELETE_FLOW_COPY, DELETE_REASONS, canConfirmDelete, clearDeviceCaches, showDeleteSubscriptionWarning } from "@/lib/settingsUi";
import { postJson } from "@/lib/api";
import { useApp } from "@/lib/store";
import type { AccountDeletionReason } from "@/lib/accountDeletion";

export default function DeleteAccountPage() {
  return (
    <SettingsSubpage title="Delete account">
      {() => <DeleteFlow />}
    </SettingsSubpage>
  );
}

function DeleteFlow() {
  const app = useApp();
  const paywall = isPaywallEnabled();
  const warn = showDeleteSubscriptionWarning(paywall, app.subscriptionActive);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [reason, setReason] = useState<AccountDeletionReason | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (step !== 4) return;
    const timer = window.setTimeout(() => {
      void finish();
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [step]);

  async function finish() {
    app.forgetDevice();
    await clearDeviceCaches();
    window.location.assign("/");
  }

  async function remove() {
    if (!canConfirmDelete(typed) || busy) return;
    setBusy(true);
    setError(false);
    const result = await postJson("/api/account/delete", { confirm: "DELETE", reason: reason ?? undefined });
    if (result.status === 200) {
      app.forgetDevice();
      await clearDeviceCaches();
      await postJson("/api/auth/signout");
      setStep(4);
      setBusy(false);
      return;
    }
    setBusy(false);
    setError(true);
  }

  if (step === 1) {
    return (
      <div className="space-y-4">
        <h2 className="font-serif text-2xl font-medium tracking-[-0.04em]">{DELETE_FLOW_COPY.step1Title}</h2>
        <p className="text-[15px] text-muted">{DELETE_FLOW_COPY.step1Body}</p>
        {warn && (
          <p className="text-[15px] text-ink">
            {DELETE_FLOW_COPY.activeSubscription}{" "}
            <Link href="/refunds" className="font-semibold text-accent">
              {DELETE_FLOW_COPY.refundsLink}
            </Link>
          </p>
        )}
        <a href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Request a copy of my data")}`} className="flex min-h-11 items-center font-semibold text-accent">
          {DELETE_FLOW_COPY.requestCopy}
        </a>
        <Button onClick={() => setStep(2)}>{DELETE_FLOW_COPY.continue}</Button>
        <SignOutInstead />
      </div>
    );
  }

  if (step === 2) {
    return (
      <div className="space-y-4">
        <h2 className="font-serif text-2xl font-medium tracking-[-0.04em]">{DELETE_FLOW_COPY.step2Title}</h2>
        <div className="overflow-hidden rounded-[22px] border border-line bg-surface">
          {DELETE_REASONS.map((item) => (
            <button
              key={item.code}
              type="button"
              aria-pressed={reason === item.code}
              onClick={() => setReason(item.code)}
              className={`flex min-h-[52px] w-full items-center px-4 text-left text-[16px] font-medium active:bg-inset ${reason === item.code ? "bg-pale text-link" : ""}`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <Button onClick={() => setStep(3)}>{DELETE_FLOW_COPY.continue}</Button>
        <Button variant="neutral" onClick={() => { setReason(null); setStep(3); }}>
          {DELETE_FLOW_COPY.skip}
        </Button>
      </div>
    );
  }

  if (step === 3) {
    return (
      <div className="space-y-4">
        <h2 className="font-serif text-2xl font-medium tracking-[-0.04em]">{DELETE_FLOW_COPY.step3Title}</h2>
        <p className="text-[15px] text-muted">{DELETE_FLOW_COPY.step3Body}</p>
        <input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoCapitalize="characters"
          autoComplete="off"
          className="h-[52px] w-full rounded-control border border-line bg-surface px-4 text-base"
          aria-label={DELETE_FLOW_COPY.step3Body}
        />
        <button
          type="button"
          disabled={!canConfirmDelete(typed) || busy}
          onClick={() => void remove()}
          className="flex min-h-[52px] w-full items-center justify-center rounded-full bg-[#ff3b30] font-semibold text-white disabled:bg-disabled"
        >
          {DELETE_FLOW_COPY.deleteButton}
        </button>
        {error && <p role="alert" className="text-sm text-[#ff3b30]">{DELETE_FLOW_COPY.deleteError}</p>}
        <Link href="/settings" className="flex min-h-11 items-center justify-center font-semibold text-accent">
          {DELETE_FLOW_COPY.keepAccount}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className="font-serif text-2xl font-medium tracking-[-0.04em]">{DELETE_FLOW_COPY.step4Title}</h2>
      <p className="text-[15px] text-muted">{DELETE_FLOW_COPY.step4Body}</p>
      <Button onClick={() => void finish()}>{DELETE_FLOW_COPY.backHome}</Button>
    </div>
  );
}

function SignOutInstead() {
  const app = useApp();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [unsaved, setUnsaved] = useState(false);

  async function signOut(force = false) {
    setBusy(true);
    const result = await app.signOut(force);
    if (result === "done") return window.location.assign("/");
    setBusy(false);
    if (result === "unsaved") setUnsaved(true);
    else toast(NO_CONNECTION);
  }

  return (
    <>
      <Button variant="neutral" disabled={busy} onClick={() => void signOut()}>
        {DELETE_FLOW_COPY.signOutInstead}
      </Button>
      {unsaved && (
        <Sheet title="Not everything is saved" onClose={() => setUnsaved(false)}>
          <p className="mb-4 text-muted">Some of what you logged on this device hasn&apos;t reached your account yet. Signing out now would lose it.</p>
          <div className="space-y-2">
            <Button onClick={() => setUnsaved(false)}>Stay signed in</Button>
            <Button variant="amber" disabled={busy} onClick={() => void signOut(true)}>Sign out anyway</Button>
          </div>
        </Sheet>
      )}
    </>
  );
}
