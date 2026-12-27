"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Skeleton } from "@/components/layout/AppScreen";
import { buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { explainNumbers } from "@/lib/logic/numbers";
import { missingRequiredQuizFields } from "@/lib/profile/required";
import { useApp } from "@/lib/store";

/** Opens from the plan preview, so it can't ask for an account. It only reads what is on this device. */
export function NumbersScreen() {
  const { state, today } = useApp();
  const router = useRouter();
  if (!state || !today) return <Skeleton />;
  const { profile, targets } = state;
  const ready = profile && targets && missingRequiredQuizFields(profile).length === 0;
  const changes = state.personal.weekly?.changes ?? [];
  return (
    <main className="mx-auto max-w-md px-4 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(8px+env(safe-area-inset-top))]">
      <button type="button" aria-label="Back" onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))} className="btn-sheen -ml-1 grid size-11 place-items-center rounded-full border border-line">
        <ArrowLeft size={22} aria-hidden />
      </button>
      <h1 className="screen-title mb-2 mt-4">Why these numbers</h1>
      {ready ? (
        <>
          <p className="mb-5 text-muted">Here is how we got from you to your plan. These are estimates, and your weigh-ins improve them.</p>
          <ol className="space-y-3">
            {explainNumbers({ ...state, profile, targets }, today).map((s) => (
              <li key={s.id}>
                <Card className="rounded-[22px]">
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="font-semibold">{s.title}</h2>
                    <p className="shrink-0 text-lg font-bold tabular-nums">{s.value}</p>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{s.text}</p>
                </Card>
              </li>
            ))}
          </ol>
          {changes.length > 0 && (
            <section className="mt-6">
              <h2 className="mb-2 font-semibold">Weekly changes</h2>
              <ul className="space-y-2 text-sm">
                {[...changes].reverse().map((c) => (
                  <li key={c.date} className="flex justify-between gap-3 tabular-nums">
                    <span className="text-muted">{new Date(`${c.date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })} · {c.reason === "too_fast" ? "losing faster than planned" : "losing slower than planned"}</span>
                    <span className="shrink-0 font-semibold">{c.from.toLocaleString("en-US")} to {c.to.toLocaleString("en-US")}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      ) : (
        <>
          <p className="mb-6 text-muted">Answer a few questions first, and we&apos;ll show how your numbers are worked out.</p>
          <Link href="/onboarding" className={buttonClass()}>Start the quiz</Link>
        </>
      )}
      <div className="mt-8"><Disclaimer /></div>
    </main>
  );
}
