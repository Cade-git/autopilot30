"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { postJson } from "@/lib/api";
import { problemText } from "./SignInForm";
import { TextField } from "./TextField";

export function NewPasswordForm({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    const { status, data } = await postJson("/api/auth/reset", { token, password });
    if (status === 200) return window.location.assign("/signin");
    setBusy(false);
    setError(data.error ?? "failed");
  }
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <TextField
        label="New password" type="password" autoComplete="new-password" minLength={8} value={password}
        onChange={(e) => setPassword(e.target.value)} hint="At least 8 characters. Your other devices will be signed out."
      />
      {error === "bad_link" ? (
        <p role="alert" className="text-sm text-streak-dark">This link has expired or was already used. <Link href="/signin" className="underline">Ask for a new one</Link>.</p>
      ) : (
        !!error && <p role="alert" className="text-sm text-streak-dark">{problemText(error)}</p>
      )}
      <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save and sign in"}</Button>
    </form>
  );
}
