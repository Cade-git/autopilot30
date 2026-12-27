"use client";

import { useMemo, useState } from "react";
import { ReviewPrompt } from "@/components/review/ReviewPrompt";
import type { ReviewSubmission } from "@/components/review/ReviewPrompt";
import { Button } from "@/components/ui/Button";

export function ReviewPreviewClient({ appDay }: { appDay?: number }) {
  const [open, setOpen] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failNext, setFailNext] = useState(false);
  const [last, setLast] = useState<ReviewSubmission | null>(null);

  const dayLabel = useMemo(() => (typeof appDay === "number" ? `appDay=${appDay}` : "appDay omitted (fallback copy)"), [appDay]);

  return (
    <main className="mx-auto min-h-svh max-w-lg px-4 py-8">
      <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Dev preview</p>
      <h1 className="mt-1 font-serif text-2xl font-medium tracking-[-0.04em]">Review prompt</h1>
      <p className="mt-2 text-sm text-muted">{dayLabel}. Hidden in production.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="md" onClick={() => { setError(null); setOpen(true); }}>
          Open prompt
        </Button>
        <Button size="md" variant="neutral" onClick={() => setFailNext((value) => !value)}>
          {failNext ? "Next submit fails" : "Next submit succeeds"}
        </Button>
      </div>
      {last && (
        <pre className="mt-4 overflow-x-auto rounded-control border border-line bg-surface p-3 text-xs tabular-nums text-muted">
          {JSON.stringify(last, null, 2)}
        </pre>
      )}
      <ReviewPrompt
        open={open}
        appDay={appDay}
        submitting={submitting}
        error={error}
        onDismiss={() => setOpen(false)}
        onSubmit={async (submission) => {
          setSubmitting(true);
          setError(null);
          await new Promise((resolve) => window.setTimeout(resolve, 450));
          setSubmitting(false);
          if (failNext) {
            setError("Could not send that just now. Try again.");
            throw new Error("preview-fail");
          }
          setLast(submission);
        }}
      />
    </main>
  );
}
