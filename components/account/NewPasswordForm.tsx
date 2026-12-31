"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { postJson } from "@/lib/api";
import { problemText } from "./SignInForm";
import { useHydrated } from "./useHydrated";
import { TextField } from "./TextField";

/** Where "Ask for a new link" goes: sign-in, already on the form that emails one. */
export const NEW_LINK_PATH = "/signin?mode=forgot";

/** A used-up link cannot save anything. The fields go, so nobody tries twice, and the way forward is the main button. */
export function ResetLinkGone() {
  return (
    <div className="space-y-4">
      <p role="alert" className="text-sm leading-5 text-streak-dark">This link has expired or was already used.</p>
      <Link href={NEW_LINK_PATH} className={buttonClass()}>Ask for a new link</Link>
    </div>
  );
}

export function NewPasswordForm({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const hydrated = useHydrated();

  async function submit() {
    setBusy(true);
    setError(null);
    const { status, data } = await postJson("/api/auth/reset", { token, password });
    if (status === 200) return window.location.assign("/signin");
    setBusy(false);
    setError(data.error ?? "failed");
  }
  if (error === "bad_link") return <ResetLinkGone />;
  return (
    <form method="post" className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <TextField
        label="New password" type="password" autoComplete="new-password" minLength={8} value={password}
        onChange={(e) => setPassword(e.target.value)} hint="At least 8 characters. Your other devices will be signed out."
      />
      {!!error && <p role="alert" className="text-sm text-streak-dark">{problemText(error)}</p>}
      <Button type={hydrated ? "submit" : "button"} disabled={busy}>{busy ? "Saving…" : "Save and sign in"}</Button>
    </form>
  );
}
