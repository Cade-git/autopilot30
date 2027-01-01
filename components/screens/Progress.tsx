"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AppScreen } from "@/components/layout/AppScreen";
import type { ReadyState } from "@/components/layout/AppScreen";
import { AdherenceSummary } from "@/components/progress/AdherenceSummary";
import { HydrationSummary } from "@/components/progress/HydrationSummary";
import { PaceSummary } from "@/components/progress/PaceSummary";
import { ProgressTiles } from "@/components/progress/ProgressTiles";
import { ResetButton } from "@/components/progress/ResetButton";
import { WaterWeightCard } from "@/components/progress/WaterWeightCard";
import { WorkoutHistory } from "@/components/progress/WorkoutHistory";
import { WeightChart } from "@/components/progress/WeightChart";
import { useInstall } from "@/components/pwa/InstallProvider";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { Sheet } from "@/components/ui/Sheet";
import { REFUND_PROMISE } from "@/lib/clickwrap";
import { isPaywallEnabled } from "@/lib/flags";
import { NO_CONNECTION, useToast } from "@/components/ui/Toast";
import { weightSeries } from "@/lib/calc";
import { targetsOn } from "@/lib/checkin";
import { formatShortDate } from "@/lib/dates";
import { isDemo, isFilming } from "@/lib/demo";
import { demoSessionActive } from "@/lib/demoSession";
import { isFreshStartDay, progressTiles } from "@/components/progress/pace";
import { latestWeightKg, resolveWaterTargetOz } from "@/lib/logic/water";
import { daysFollowed, missedDays } from "@/lib/progress";
import { useApp } from "@/lib/store";

/** How long a reset can be taken back. After that the days in between may hold new entries. */
const RESET_UNDO_MS = 6000;

export default function ProgressPage() {
  return <AppScreen>{(state) => <Progress state={state} />}</AppScreen>;
}

function Progress({ state }: { state: ReadyState }) {
  const app = useApp();
  const toast = useToast();
  const router = useRouter();
  const { installed, openGuide } = useInstall();
  const [confirming, setConfirming] = useState(false);
  /** A reset just happened. It is said where the button was, so nothing else slides under the thumb. */
  const [resetNote, setResetNote] = useState<{ previous: ReadyState["logs"]; undo: boolean } | null>(null);
  const column = useRef<HTMLDivElement>(null);
  /** The reset button and its note take each other's place, last in the column: whoever pressed one goes on at the other. */
  const followReset = () => window.requestAnimationFrame(() => (column.current?.lastElementChild as HTMLElement | null)?.focus({ preventScroll: true }));
  useEffect(() => {
    if (!resetNote?.undo) return;
    const timer = window.setTimeout(() => {
      // Undo goes now. Whoever is on it stays on the note.
      const note = column.current?.lastElementChild;
      if (note instanceof HTMLElement && note.contains(document.activeElement)) note.focus({ preventScroll: true });
      setResetNote((now) => now && { ...now, undo: false });
    }, RESET_UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [resetNote]);
  // This screen is kept while another tab is in front. Days may be logged there in the meantime, and taking the reset
  // back would wipe them: the note and its Undo go when the screen is put away.
  useEffect(() => () => setResetNote(null), []);
  const { profile, plan, logs } = state;
  const demo = isDemo(state);
  const filming = isFilming(state);
  const quizDemo = demoSessionActive();
  const changes = state.adjustments.filter((a) => a.approved);
  const { today } = app;

  // Weigh-ins from an earlier 30 days stay on the chart.
  const firstWeighIn = Object.values(logs).filter((l) => l.weightKg !== undefined).map((l) => l.date).sort()[0];
  const start = firstWeighIn && firstWeighIn < profile.startDate ? firstWeighIn : profile.startDate;
  const points = weightSeries(logs, start, today);
  const averages = points.flatMap((p) => (p.avgKg === null ? [] : [p.avgKg]));
  const tiles = progressTiles({
    averagesKg: averages,
    weighIns: points.filter((p) => p.weightKg !== null).length,
    units: profile.units,
    startKg: profile.startWeightKg,
    goalKg: profile.goalWeightKg,
    followed: daysFollowed(state),
    fresh: isFreshStartDay(plan, today),
  });
  const footerLink = "flex min-h-11 items-center text-sm font-medium text-muted underline underline-offset-4";
  const missed = missedDays(plan, logs, today).length > 0;
  const hydration = (
    <HydrationSummary
      logs={logs}
      today={today}
      targetOz={resolveWaterTargetOz(state.waterTargetOz, latestWeightKg(logs, profile.startWeightKg, today))}
      unit={state.waterUnit}
    />
  );

  return (
    <>
      <h1 className="screen-title">Progress</h1>
      <PaceSummary plan={plan} logs={logs} startDate={profile.startDate} today={today} units={profile.units} sinceStart={tiles.find((t) => t.label === "Since start")?.value} />
      <ProgressTiles tiles={tiles} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-6">
      <div className="space-y-4">
      <WeightChart points={points} goalKg={profile.goalWeightKg} units={profile.units} />
      <WaterWeightCard />
      {/* On a wide screen the two columns stay about the same length. On a phone it keeps its place after the 30 days. */}
      <div className="hidden lg:block">{hydration}</div>
      {changes.length > 0 && (
        <Card>
          <h2 className="card-title">Changes to your plan</h2>
          <ul className="mt-2 space-y-1 text-body-sm text-muted">
            {changes.map((c) => (
              <li key={c.startsOn} className="tabular-nums">From {formatShortDate(c.startsOn)}: {c.calorieTarget.toLocaleString("en-US")} kcal, {c.stepTarget.toLocaleString("en-US")} steps</li>
            ))}
          </ul>
        </Card>
      )}
      </div>
      <div ref={column} className="space-y-4">
      <AdherenceSummary plan={plan} logs={logs} today={today} targetsOn={(date) => targetsOn(state, date)} units={profile.units} />
      <div className="lg:hidden">{hydration}</div>
      <WorkoutHistory logs={state.workoutLogs} today={today} />
      {missed ? (
        <ResetButton
          hasMissedDays
          onReset={() => {
            setResetNote({ previous: { ...state.logs }, undo: true });
            app.forgiveMissedDays();
            followReset();
          }}
        />
      ) : resetNote && (
        // The same height as the button it replaces, and plain words with a check: a grey pill read as a button switched off.
        <div role="status" tabIndex={-1} className="flex min-h-[52px] items-center gap-x-2 text-sm font-semibold text-ink outline-none">
          <Check size={18} strokeWidth={2.75} className="shrink-0 text-streak-dark" aria-hidden />
          <span className="flex-1 text-balance">
            Fresh start. Today&apos;s the only day that matters.
          </span>
          {resetNote.undo && (
            <button
              type="button"
              className="-mr-2 inline-flex min-h-11 shrink-0 items-center rounded-full px-2 font-semibold text-link transition-transform duration-press active:scale-[0.978]"
              onClick={() => {
                app.restoreLogs(resetNote.previous);
                setResetNote(null);
                followReset();
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
      </div>
      </div>

      <footer className="pt-3">
        <div className="mb-3 flex flex-wrap justify-center gap-x-6">
          {demo ? (
            <Link href={state.access === "paid" ? "/onboarding" : "/#price"} className={footerLink}>Get my own plan</Link>
          ) : filming ? (
            <Link href="/settings" className={footerLink}>Settings</Link>
          ) : quizDemo ? (
            <>
              <Link href="/demo/edit" className={footerLink}>Edit my stats</Link>
              <Link href="/settings" className={footerLink}>Settings</Link>
            </>
          ) : (
            <>
              <Link href="/onboarding?edit=1" className={footerLink}>Edit my stats</Link>
              <Link href="/settings" className={footerLink}>Settings</Link>
              <Link href="/account" className={footerLink}>Account</Link>
            </>
          )}
          {/* Only for someone still in a browser tab. Once it is on the Home Screen there is nothing left to add. */}
          {installed === false && <button type="button" className={footerLink} onClick={() => openGuide()}>Add to Home Screen</button>}
          {isPaywallEnabled() && state.access === "paid" && !filming && !quizDemo && <Link href="/settings" className={footerLink}>Manage or cancel subscription</Link>}
          {isPaywallEnabled() && state.access === "paid" && !filming && !quizDemo && <p className="w-full text-center text-sm text-muted">{REFUND_PROMISE}</p>}
          {demo && <button type="button" className={footerLink} onClick={async () => { if (await app.reloadDemo(16)) router.push("/today"); else toast(NO_CONNECTION); }}>Preview a plan check-in</button>}
          {demo && <button type="button" className={footerLink} onClick={() => setConfirming(true)}>Reset demo data</button>}
        </div>
        <Disclaimer />
      </footer>

      {confirming && (
        <Sheet title="Reset demo data?" onClose={() => setConfirming(false)}>
          <p className="mb-4 text-muted">This puts the sample user back on Day 7 and drops the changes you made to it.</p>
          <div className="space-y-2">
            <Button onClick={async () => { const ok = await app.reloadDemo(); setConfirming(false); window.scrollTo(0, 0); toast(ok ? "Demo data reset." : NO_CONNECTION); }}>Reset demo data</Button>
            <Button variant="neutral" onClick={() => setConfirming(false)}>Keep my data</Button>
          </div>
        </Sheet>
      )}
    </>
  );
}
