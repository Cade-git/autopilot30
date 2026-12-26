"use client";

import { Button } from "@/components/ui/Button";

/** Shown instead of a blank page if a screen crashes. Saved data is untouched. */
export default function ErrorScreen({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 text-center">
      <h1 className="font-serif text-2xl font-medium tracking-[-0.04em]">This page didn&apos;t load</h1>
      <p className="mb-6 mt-2 text-muted">Your plan and weigh-ins are still saved on this device.</p>
      <Button onClick={reset}>Try again</Button>
    </main>
  );
}
