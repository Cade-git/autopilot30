"use client";

import { Check } from "lucide-react";
import { useRef, useState } from "react";
import { getCheckIn } from "@/lib/checkin";
import { createStalledDemoState } from "@/lib/demoSeed";
import { getMeal, SLOT_LABEL } from "@/lib/plan";
import { dayPortions, formatPortion } from "@/lib/portions";
import { kgToLb } from "@/lib/units";
import { useScrollProgress } from "./useScrollProgress";

const TODAY = "2027-01-16";
const DEMO = createStalledDemoState(TODAY);
const CHECK_IN = getCheckIn({ ...DEMO, profile: DEMO.profile!, targets: DEMO.targets! }, TODAY)!;
const TOMORROW = DEMO.plan.find((d) => d.date > TODAY)!;
const WEIGHTS = Object.values(DEMO.logs).map((l) => kgToLb(l.weightKg!));
const X = (i: number) => 20 + (i / (WEIGHTS.length - 1)) * 510;
const Y = (lb: number) => Math.round((181 - lb) * 52 * 10) / 10;

/** The real check-in, run on sample data. */
export function StallDemo() {
  const ref = useRef<HTMLElement>(null);
  useScrollProgress(ref, "passing");
  const [approved, setApproved] = useState(false);
  const kcal = (approved ? CHECK_IN.proposed : CHECK_IN.current).calorieTarget;
  const portions = dayPortions(TOMORROW, kcal);

  return (
    <section ref={ref} className="stall bg-pine text-white">
      <div className="mx-auto max-w-[1200px] px-5 py-28 lg:px-10 lg:py-44">
        <h2 className="max-w-[15ch] text-balance text-[clamp(2.6rem,6.4vw,5.6rem)] font-bold leading-[0.96] tracking-[-0.042em]">Scale stuck? It notices before you quit.</h2>
        <p className="mt-6 max-w-[38rem] text-lg leading-snug text-white/80 lg:text-xl">
          Most plans leave you guessing when the number stops moving. This one checks whether you followed the plan, works out one small change, and asks you first.
        </p>

        <div className="mt-14 grid grid-cols-1 items-center gap-10 lg:mt-20 lg:grid-cols-[1.25fr_1fr] lg:gap-16">
          <figure className="min-w-0">
            <svg viewBox="0 0 600 280" className="w-full" role="img" aria-label="Sample chart: two weeks of daily weigh-ins that level off around 178 pounds">
              {[180, 178, 176].map((lb) => (
                <g key={lb}>
                  <line x1={20} x2={530} y1={Y(lb)} y2={Y(lb)} stroke="#fff" opacity={0.14} />
                  <text x={544} y={Y(lb) + 6} fill="#fff" opacity={0.75} fontSize={17}>{lb} lb</text>
                </g>
              ))}
              <polyline className="stall-line" pathLength={1} points={WEIGHTS.map((w, i) => `${X(i).toFixed(1)},${Y(w)}`).join(" ")} fill="none" stroke="#10B981" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <figcaption className="mt-2 text-sm text-white/60">Sample data. Fifteen days in, every meal and step ticked, and the weight has flattened out.</figcaption>
          </figure>

          <div className="min-w-0 rounded-card bg-white p-6 text-ink shadow-phone lg:p-7">
            <h3 className="text-2xl font-bold leading-tight tracking-[-0.035em]">{approved ? "Done. It starts tomorrow." : "Your weight has held steady. Want a small change?"}</h3>
            <p className="mt-3 flex items-baseline gap-2">
              <span key={kcal} className="animate-fade text-[56px] font-bold leading-none tracking-[-0.045em] tabular-nums">{kcal.toLocaleString("en-US")}</span>
              <span className="text-muted">calories a day</span>
            </p>
            <ul className="mt-5 divide-y divide-line border-y border-line">
              {TOMORROW.meals.map((m) => (
                <li key={m.slot} className="flex justify-between gap-4 py-2.5 text-[15px]">
                  <span className="truncate"><span className="text-muted">{SLOT_LABEL[m.slot]} </span>{getMeal(m.mealId).name}</span>
                  <span className="shrink-0 font-semibold">{formatPortion(portions[m.slot].portion)}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setApproved(!approved)}
              className={`mt-5 flex min-h-14 w-full items-center justify-center gap-2 rounded-full text-[17px] font-bold transition-colors ${approved ? "bg-inset text-ink" : "bg-action text-white hover:bg-action-dark"}`}
            >
              {approved ? <><Check size={20} strokeWidth={3} aria-hidden /> Undo and look again</> : "Yes, change it"}
            </button>
            <p className="mt-3 text-center text-sm text-muted">{approved ? "Meals and grocery list resized for you." : "Nothing changes unless you say yes."}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
