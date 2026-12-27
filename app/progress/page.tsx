"use client";

import { Smartphone } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AppScreen } from "@/components/layout/AppScreen";
import type { ReadyState } from "@/components/layout/AppScreen";
import { AdherenceSummary } from "@/components/progress/AdherenceSummary";
import { ConsistencyCard } from "@/components/progress/ConsistencyCard";
import { GoalCard } from "@/components/progress/GoalCard";
import { HydrationSummary } from "@/components/progress/HydrationSummary";
import { ResetButton } from "@/components/progress/ResetButton";
import { WaterWeightCard } from "@/components/progress/WaterWeightCard";
import { WorkoutHistory } from "@/components/progress/WorkoutHistory";
import { WeightChart } from "@/components/progress/WeightChart";
import { useInstall } from "@/components/pwa/InstallProvider";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { Sheet } from "@/components/ui/Sheet";
import { ManageSubscription } from "@/components/account/ManageSubscription";
import { REFUND_PROMISE } from "@/lib/clickwrap";
import { isPaywallEnabled } from "@/lib/flags";
import { NO_CONNECTION, useToast } from "@/components/ui/Toast";
import { weightSeries } from "@/lib/calc";
import { targetsOn } from "@/lib/checkin";
import { formatShortDate } from "@/lib/dates";
import { isDemo, isFilming } from "@/lib/demo";
import { demoSessionActive } from "@/lib/demoSession";
import { isFreshStartDay } from "@/components/progress/pace";
import { latestWeightKg, resolveWaterTargetOz } from "@/lib/logic/water";
import { currentDayNumber } from "@/lib/plan";
import { adherence, missedDays, paceBadge, projectGoal, streak, weeklyConsistency } from "@/lib/progress";
import { needsSampleTrend, withSampleTrend } from "@/lib/sampleTrend";
import { useApp } from "@/lib/store";
import { formatWeight, formatWeightChange } from "@/lib/units";

export default function ProgressPage() {
  return <AppScreen>{(state) => <Progress state={state} />}</AppScreen>;
}

function Progress({ state }: { state: ReadyState }) {
  const app = useApp();
  const toast = useToast();
  const router = useRouter();
  const { openGuide } = useInstall();
  const [confirming, setConfirming] = useState(false);
  const { profile, plan, logs } = state;
  const demo = isDemo(state);
  const filming = isFilming(state);
  const quizDemo = demoSessionActive();
  const changes = state.adjustments.filter((a) => a.approved);
  const { today } = app;

  // The quiz demo is always on day 1, so it borrows a sample history. The screen says so.
  const borrowed = quizDemo && needsSampleTrend(state, today);
  const view = borrowed ? withSampleTrend(state, today) : state;
  const now = { plan: view.plan, logs: view.logs, profile: view.profile, targets: targetsOn(state, today) };
  const projection = projectGoal(now, today);

  // Weigh-ins from an earlier 30 days stay on the chart.
  const firstWeighIn = Object.values(view.logs).filter((l) => l.weightKg !== undefined).map((l) => l.date).sort()[0];
  const start = firstWeighIn && firstWeighIn < view.profile.startDate ? firstWeighIn : view.profile.startDate;
  const points = weightSeries(view.logs, start, today);
  const averages = points.flatMap((p) => (p.avgKg === null ? [] : [p.avgKg]));
  const latest = averages.at(-1);
  const change = latest === undefined ? null : latest - averages[0];

  const tiles = [
    { label: "7-day average", value: latest === undefined ? "—" : formatWeight(latest, profile.units) },
    { label: "Since start", value: change === null ? "—" : formatWeightChange(change, profile.units), good: change !== null && change < 0 },
    { label: "Current streak", value: `${streak(view.plan, view.logs, today)} d` },
    { label: "Adherence", value: isFreshStartDay(view.plan, today) ? "Day 1" : `${adherence(view.plan, view.logs, today)}%` },
  ];
  const footerLink = "flex min-h-11 items-center text-sm font-medium text-muted underline underline-offset-4";

  return (
    <>
      <h1 className="screen-title">Progress</h1>
      {borrowed && (
        <p className="rounded-control bg-pale px-4 py-3 text-[15px] text-link">Sample data: how your plan could look on day {currentDayNumber(view.profile.startDate, today)}. Real results vary.</p>
      )}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-6">
      <div className="space-y-4">
      <GoalCard badge={paceBadge(now, today)} projection={projection} goalKg={profile.goalWeightKg} units={profile.units} day={currentDayNumber(view.profile.startDate, today)} today={today} />
      <WeightChart logs={view.logs} startDate={view.profile.startDate} today={today} goalKg={profile.goalWeightKg} units={profile.units} projection={projection} sample={demo || filming || borrowed} />
      <WaterWeightCard />
      {changes.length > 0 && (
        <Card>
          <h2 className="card-title">Plan changes you approved</h2>
          <ul className="mt-2 space-y-1 text-[15px] text-muted">
            {changes.map((c) => (
              <li key={c.startsOn} className="tabular-nums">From {formatShortDate(c.startsOn)}: {c.calorieTarget.toLocaleString("en-US")} kcal, {c.stepTarget.toLocaleString("en-US")} steps</li>
            ))}
          </ul>
        </Card>
      )}
      </div>
      <div className="space-y-4">
      <ConsistencyCard week={weeklyConsistency(view.plan, view.logs, today)} />
      <div className="grid grid-cols-2 gap-3">
        {tiles.map((t) => (
          <Card key={t.label}>
            <p className="text-sm text-muted">{t.label}</p>
            <p className={`mt-1 whitespace-nowrap text-[28px] font-bold leading-tight tracking-tight tabular-nums ${t.good ? "text-action" : ""}`}>{t.value}</p>
          </Card>
        ))}
      </div>
      <AdherenceSummary plan={plan} logs={logs} today={today} targetsOn={(date) => targetsOn(state, date)} units={profile.units} />
      <HydrationSummary
        logs={logs}
        today={today}
        targetOz={resolveWaterTargetOz(state.waterTargetOz, latestWeightKg(logs, profile.startWeightKg, today))}
        unit={state.waterUnit}
      />
      <WorkoutHistory logs={state.workoutLogs} today={today} />
      <ResetButton
        hasMissedDays={missedDays(plan, logs, today).length > 0}
        onReset={() => {
          const previous = { ...state.logs };
          app.forgiveMissedDays();
          toast("Fresh start. Today's the only day that matters.", {
            actionLabel: "Undo",
            onAction: () => app.restoreLogs(previous),
          });
        }}
      />
      <Button variant="outline" onClick={openGuide}><Smartphone size={18} aria-hidden /> Add to Home Screen</Button>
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
          {isPaywallEnabled() && state.access === "paid" && !filming && !quizDemo && <ManageSubscription className={footerLink} />}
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
