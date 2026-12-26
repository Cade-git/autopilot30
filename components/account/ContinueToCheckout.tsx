"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { postJson } from "@/lib/api";
import type { BillingPlan } from "@/lib/config";

/** Straight from signing in to the payment page, without pressing "buy" a second time. */
export function ContinueToCheckout({ interval }: { interval: BillingPlan }) {
  const [problem, setProblem] = useState<string | null>(null);

  const go = useCallback(async () => {
    const { status, data } = await postJson("/api/checkout", { interval });
    if (status === 200 && typeof data.url === "string") return window.location.assign(data.url);
    setProblem(status === 503 ? "You're signed in, but checkout isn't open yet." : "You're signed in, but the payment page didn't open.");
  }, [interval]);
  useEffect(() => void go(), [go]);

  if (!problem) return <p role="status" className="text-center text-muted">Opening the payment page…</p>;
  return (
    <>
      <p role="alert" className="mb-4 text-center">{problem}</p>
      <Button onClick={() => { setProblem(null); void go(); }}>Try again</Button>
    </>
  );
}
