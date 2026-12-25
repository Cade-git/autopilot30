"use client";

import { Smartphone } from "lucide-react";
import Link from "next/link";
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
import { DEMO_MODE } from "@/lib/config";
import { adherence, missedDays, streak } from "@/lib/progress";
import { useApp } from "@/lib/store";
import { formatWeight, formatWeightChange } from "@/lib/units";

export default function ProgressPage() {
  return <AppScreen>{(state) => <Progress state={state} />}</AppScreen>;
}

function Progress({ state }: { state: ReadyState }) {
  const app = useApp();
  const toast = useToast();
  const { openGuide } = useInstall();
  const [confirming, setConfirming] = useState(false);
  const { profile, targets, plan, logs } = state;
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
      <div className="grid grid-cols-2 gap-3">
        {tiles.map((t) => (
          <Card key={t.label}>
            <p className="text-sm text-muted">{t.label}</p>
            <p className={`mt-1 whitespace-nowrap text-[28px] font-bold leading-tight tracking-tight tabular-nums ${t.good ? "text-brand-dark" : ""}`}>{t.value}</p>
          </Card>
        ))}
      </div>
      <WeightChart points={points} goalKg={profile.goalWeightKg} units={profile.units} />
      <WaterWeightCard />
      <AdherenceSummary plan={plan} logs={logs} today={today} targets={targets} units={profile.units} />
      <ResetButton
        hasMissedDays={missedDays(plan, logs, today).length > 0}
        onReset={() => { app.forgiveMissedDays(); toast("Fresh start. Today's the only day that matters."); }}
      />
      <Button variant="outline" onClick={openGuide}><Smartphone size={18} aria-hidden /> Add to Home Screen</Button>

      <footer className="pt-3">
        <div className="mb-3 flex justify-center gap-6">
          <Link href="/onboarding?edit=1" className={footerLink}>Edit my stats</Link>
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
