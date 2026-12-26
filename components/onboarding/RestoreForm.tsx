"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

const PROBLEMS: Record<number, string> = {
  400: "That code isn't complete. It has 20 letters and numbers.",
  403: "This code has been used on 10 devices this year, which is the limit.",
  404: "We couldn't find a purchase with that code. If you just paid, wait a minute and try again.",
  429: "Too many tries. Wait a minute and try again.",
};

export function RestoreForm() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/restore", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    }).catch(() => null);
    if (res?.ok) return window.location.assign("/today");
    setBusy(false);
    setError(PROBLEMS[res?.status ?? 0] ?? "That didn't work just now. Check your connection and try again.");
  }

  return (
    <form className="mt-2" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <label htmlFor="code" className="text-muted">Enter the restore code from your receipt, or from this page on the device you bought it with.</label>
      <input
        id="code" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={60}
        aria-invalid={!!error} aria-describedby={error ? "code-error" : undefined}
        className="mb-3 mt-5 h-[52px] w-full rounded-control border border-line bg-white px-4 text-base uppercase"
      />
      {error && <p id="code-error" role="alert" className="mb-3 text-sm text-streak-dark">{error}</p>}
      <Button type="submit" disabled={busy || !code.trim()}>{busy ? "Checking…" : "Restore access"}</Button>
      <Link href="/#price" className="mt-3 flex min-h-11 items-center justify-center font-semibold text-action">I haven&apos;t bought it yet</Link>
    </form>
  );
}
