"use client";

import { Smartphone } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AppScreen } from "@/components/layout/AppScreen";
import type { ReadyState } from "@/components/layout/AppScreen";
import { AdherenceSummary } from "@/components/progress/AdherenceSummary";
import { ResetButton } from "@/components/progress/ResetButton";
import { WaterWeightCard } from "@/components/progress/WaterWeightCard";
import { WeightChart } from "@/components/progress/WeightChart";
import { useInstall } from "@/components/pwa/InstallProvider";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { weightSeries } from "@/lib/calc";
import { targetsOn } from "@/lib/checkin";
import { DEMO_MODE } from "@/lib/config";
import { formatShortDate } from "@/lib/dates";
import { DEMO_PROFILE_ID } from "@/lib/demoSeed";
import { adherence, missedDays, streak } from "@/lib/progress";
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
  const changes = state.adjustments.filter((a) => a.approved);
  const { today } = app;

  // Weigh-ins from an earlier 30 days stay on the chart.
  const firstWeighIn = Object.values(logs).filter((l) => l.weightKg !== undefined).map((l) => l.date).sort()[0];
  const start = firstWeighIn && firstWeighIn < profile.startDate ? firstWeighIn : profile.startDate;
  const points = weightSeries(logs, start, today);
  const averages = points.flatMap((p) => (p.avgKg === null ? [] : [p.avgKg]));
  const latest = averages.at(-1);
  const change = latest === undefined ? null : latest - averages[0];

  const tiles = [
    { label: "7-day average", value: latest === undefined ? "—" : formatWeight(latest, profile.units) },
    { label: "Since start", value: change === null ? "—" : formatWeightChange(change, profile.units), good: change !== null && change < 0 },
    { label: "Current streak", value: `${streak(plan, logs, today)} d` },
    { label: "Adherence", value: `${adherence(plan, logs, today)}%` },
  ];
  const footerLink = "flex min-h-11 items-center text-sm font-medium text-muted underline underline-offset-4";

  return (
    <>
      <h1 className="screen-title">Progress</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {tiles.map((t) => (
          <Card key={t.label}>
            <p className="text-sm text-muted">{t.label}</p>
            <p className={`mt-1 whitespace-nowrap text-[28px] font-bold leading-tight tracking-tight tabular-nums ${t.good ? "text-action" : ""}`}>{t.value}</p>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-6">
      <div className="space-y-4">
      <WeightChart points={points} goalKg={profile.goalWeightKg} units={profile.units} />
      <WaterWeightCard />
      {changes.length > 0 && (
        <Card>
          <h2 className="card-title">Plan changes you approved</h2>
          <ul className="mt-2 space-y-1 text-[15px] text-muted">
            {changes.map((c) => (
              <li key={c.startsOn}>From {formatShortDate(c.startsOn)}: {c.calorieTarget.toLocaleString("en-US")} kcal, {c.stepTarget.toLocaleString("en-US")} steps</li>
            ))}
          </ul>
        </Card>
      )}
      </div>
      <div className="space-y-4">
      <AdherenceSummary plan={plan} logs={logs} today={today} targetsOn={(date) => targetsOn(state, date)} units={profile.units} />
      <ResetButton
        hasMissedDays={missedDays(plan, logs, today).length > 0}
        onReset={() => { app.forgiveMissedDays(); toast("Fresh start. Today's the only day that matters."); }}
      />
      <Button variant="outline" onClick={openGuide}><Smartphone size={18} aria-hidden /> Add to Home Screen</Button>
      </div>
      </div>

      <footer className="pt-3">
        <div className="mb-3 flex flex-wrap justify-center gap-x-6">
          <Link href="/onboarding?edit=1" className={footerLink}>Edit my stats</Link>
          {DEMO_MODE && profile.id === DEMO_PROFILE_ID && <button type="button" className={footerLink} onClick={() => { app.previewCheckIn(); router.push("/today"); }}>Preview a plan check-in</button>}
          {DEMO_MODE && <button type="button" className={footerLink} onClick={() => setConfirming(true)}>Reset demo data</button>}
        </div>
        <Disclaimer />
      </footer>

      {confirming && (
        <Sheet title="Reset demo data?" onClose={() => setConfirming(false)}>
          <p className="mb-4 text-muted">This replaces everything on this device, including any plan you made, with the sample user on Day 7.</p>
          <div className="space-y-2">
            <Button onClick={() => { app.resetDemo(); setConfirming(false); window.scrollTo(0, 0); toast("Demo data reset."); }}>Reset demo data</Button>
            <Button variant="neutral" onClick={() => setConfirming(false)}>Keep my data</Button>
          </div>
        </Sheet>
      )}
    </>
  );
}
