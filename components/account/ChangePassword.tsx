"use client";

import { useState } from "react";
import { postJson } from "@/lib/api";
import { resetProblem } from "@/lib/resetProblem";

/** One row in Settings: emails the same link as "Forgot password?". It also gives a Google account its first password. */
export function ChangePassword({ email, className }: { email: string; className: string }) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setError(null);
    const { status, data } = await postJson("/api/auth/forgot", { email });
    setBusy(false);
    if (status === 200) setSent(true);
    else setError(resetProblem(data.error));
  }

  return (
    <div>
      <button type="button" disabled={busy || sent} onClick={() => void send()} className={className}>
        {busy ? "Sending…" : "Set or change password"}
      </button>
      {sent && <p role="status" className="px-4 pb-3 text-sm text-muted">A link to choose a password is on its way to {email}. Check your spam folder too.</p>}
      {error && <p role="alert" className="px-4 pb-3 text-sm text-streak-dark">{error}</p>}
    </div>
  );
}
