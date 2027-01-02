"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { postJson } from "@/lib/api";
import { handOverDevice } from "@/lib/signedInHere";
import { useApp } from "@/lib/store";
import { Problem } from "./authFrame";
import { MIN_PASSWORD, problemText } from "./SignInForm";
import { useHydrated } from "./useHydrated";
import { TextField } from "./TextField";

/** Where "Ask for a new link" goes: sign-in, already on the form that emails one. */
export const NEW_LINK_PATH = "/signin?mode=forgot";

/** A used-up link cannot save anything. The fields go, so nobody tries twice, and the way forward is the main button. */
export function ResetLinkGone() {
  return (
    <div className="space-y-4">
      <Problem>This link has expired or was already used.</Problem>
      <Link href={NEW_LINK_PATH} className={buttonClass()}>Ask for a new link</Link>
    </div>
  );
}

export function NewPasswordForm({ token }: { token: string }) {
  const { stopSaving } = useApp();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  /** Tried with a password under 8 characters. As on sign-up, the hint says so until it is long enough. */
  const [tooShort, setTooShort] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const hydrated = useHydrated();

  async function submit() {
    // The browser's own check is off (noValidate): with a password that is too short the hint turns into the message, and nothing is sent.
    if (password.length < MIN_PASSWORD) {
      setTooShort(true);
      setError(null);
      return form.current?.querySelector("input")?.focus();
    }
    setBusy(true);
    setError(null);
    const { status, data } = await postJson("/api/auth/reset", { token, password });
    if (status === 200) {
      await handOverDevice(stopSaving);
      return window.location.assign("/signin");
    }
    setBusy(false);
    setError(data.error ?? "failed");
  }
  if (error === "bad_link") return <ResetLinkGone />;
  return (
    <form ref={form} method="post" noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <TextField
        label="New password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD} value={password}
        onChange={(e) => { setPassword(e.target.value); if (e.target.value.length >= MIN_PASSWORD) setTooShort(false); }}
        hint="At least 8 characters." hintIsProblem={tooShort}
      />
      <p className="text-sm leading-5 text-muted">Your other devices will be signed out.</p>
      {/* Room for the message, as on sign-in, so the button and the title stay put when one shows. */}
      <div className="my-1.5 min-h-10 max-[359px]:min-h-[60px]">{!!error && <Problem>{problemText(error)}</Problem>}</div>
      <Button type={hydrated ? "submit" : "button"} disabled={busy}>{busy ? "Saving…" : "Save and sign in"}</Button>
    </form>
  );
}
