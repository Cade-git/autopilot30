"use client";

import { Check } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { getMeal, SLOT_LABEL } from "@/lib/plan";
import { dayPortions, formatPortion } from "@/lib/portions";
import { kgToLb } from "@/lib/units";
import { STALL_CHECK_IN, STALL_TODAY, STALLED_DEMO } from "./demo";
import { Reveal } from "./Reveal";
import { spring, tap } from "./springs";

const TOMORROW = STALLED_DEMO.plan.find((d) => d.date > STALL_TODAY)!;
const WEIGHTS = Object.values(STALLED_DEMO.logs).map((l) => kgToLb(l.weightKg!));
const AVGS = WEIGHTS.map((_, i) => {
  const window = WEIGHTS.slice(Math.max(0, i - 6), i + 1);
  return window.reduce((a, b) => a + b, 0) / window.length;
});
const X = (i: number) => 20 + (i / (WEIGHTS.length - 1)) * 510;
const Y = (lb: number) => Math.round((181 - lb) * 52 * 10) / 10;

/** The real check-in, run on sample data. */
export function StallDemo() {
  const reduce = useReducedMotion();
  const [approved, setApproved] = useState(false);
  const kcal = (approved ? STALL_CHECK_IN.proposed : STALL_CHECK_IN.current).calorieTarget;
  const portions = dayPortions(TOMORROW, kcal);

  return (
    <section id="stall" className="bg-pine text-white">
      <div className="mx-auto max-w-[1200px] px-5 py-24 lg:px-10 lg:py-36">
        <Reveal>
          <h2 className="max-w-[15ch] text-balance font-serif text-[clamp(2.4rem,6.4vw,5.2rem)] font-medium leading-[0.96] tracking-[-0.042em]">
            Scale stuck? It notices before you quit.
          </h2>
          <p className="mt-6 max-w-[38rem] text-lg leading-snug text-white/80 lg:text-xl">
            Most plans leave you guessing when the number stops moving. This one checks whether you followed the plan, works out one small change, and asks you first.
          </p>
        </Reveal>

        <div className="mt-12 grid grid-cols-1 items-center gap-10 lg:mt-16 lg:grid-cols-[1.25fr_1fr] lg:gap-16">
          <Reveal className="min-w-0">
            <figure>
              <svg viewBox="0 0 600 280" className="w-full" role="img" aria-label="Sample chart: two weeks of daily weigh-ins that level off around 178 pounds">
                {[180, 178, 176].map((lb) => (
                  <g key={lb}>
                    <line x1={20} x2={530} y1={Y(lb)} y2={Y(lb)} stroke="#fff" opacity={0.14} />
                    <text x={544} y={Y(lb) + 6} fill="#fff" opacity={0.75} fontSize={17}>
                      {lb} lb
                    </text>
                  </g>
                ))}
                {WEIGHTS.map((w, i) => (
                  <circle key={i} cx={X(i)} cy={Y(w)} r={3.5} fill="rgb(var(--detail))" />
                ))}
                <motion.polyline
                  points={AVGS.map((w, i) => `${X(i).toFixed(1)},${Y(w)}`).join(" ")}
                  fill="none"
                  stroke="rgb(var(--accent))"
                  strokeWidth={5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={reduce ? false : { pathLength: 0 }}
                  whileInView={{ pathLength: 1 }}
                  viewport={{ once: true, margin: "-80px" }}
                  transition={{ duration: reduce ? 0 : 1.25, ease: "easeOut" }}
                />
              </svg>
              <figcaption className="mt-2 text-sm text-white/60">
                Sample data. Grey dots are daily weigh-ins. The green line is the 7-day average. Fifteen days in, the trend has flattened out.
              </figcaption>
            </figure>
          </Reveal>

          <Reveal delay={0.08} className="min-w-0">
            <div className="surface-card rounded-card p-6 text-ink lg:p-7">
              <h3 className="font-serif text-2xl font-medium leading-tight tracking-[-0.035em]">
                {approved ? "Done. It starts tomorrow." : "Your weight has held steady. Want a small change?"}
              </h3>
              <p className="mt-3 flex items-baseline gap-2">
                <motion.span
                  key={kcal}
                  initial={reduce ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={spring}
                  className="font-serif text-[56px] font-medium leading-none tracking-[-0.045em] tabular-nums"
                >
                  {kcal.toLocaleString("en-US")}
                </motion.span>
                <span className="text-muted">calories a day</span>
              </p>
              <ul className="mt-5 divide-y divide-line border-y border-line">
                {TOMORROW.meals.map((m) => (
                  <li key={m.slot} className="flex justify-between gap-4 py-2.5 text-[15px]">
                    <span className="truncate">
                      <span className="text-muted">{SLOT_LABEL[m.slot]} </span>
                      {getMeal(m.mealId).name}
                    </span>
                    <motion.span key={`${m.slot}-${kcal}`} initial={reduce ? false : { opacity: 0.4 }} animate={{ opacity: 1 }} className="shrink-0 font-semibold">
                      {formatPortion(portions[m.slot].portion)}
                    </motion.span>
                  </li>
                ))}
              </ul>
              <motion.button
                type="button"
                onClick={() => setApproved(!approved)}
                whileTap={reduce ? undefined : tap}
                className={`mt-5 flex min-h-14 w-full items-center justify-center gap-2 rounded-full text-[17px] font-bold ${
                  approved ? "bg-inset text-ink" : "bg-action text-white hover:bg-action-dark"
                }`}
              >
                {approved ? (
                  <>
                    <Check size={20} strokeWidth={3} aria-hidden /> Undo and look again
                  </>
                ) : (
                  "Yes, change it"
                )}
              </motion.button>
              <p className="mt-3 text-center text-sm text-muted">{approved ? "Meals and grocery list resized for you." : "Nothing changes unless you say yes."}</p>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
