"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { generatePlan, getMeal } from "@/lib/plan";
import { Reveal, Stagger, StaggerItem } from "./Reveal";

const DAY_ONE = generatePlan({ dietPreference: "standard", mealsPerDay: 3, startDate: "2027-01-01" })[0].meals.map((m) => getMeal(m.mealId));
const MINUTES = DAY_ONE.reduce((sum, m) => sum + m.prepMinutes, 0);

const JOB = [
  { step: "01", title: "Step on the scale", text: "Type in one number. We show the 7-day trend, so one salty dinner doesn't ruin your morning." },
  { step: "02", title: "Eat what's on the screen", text: `Four things on Day 1, ${MINUTES} minutes of making them in total. Tick them off as you go.` },
  { step: "03", title: "Go for a walk", text: "One step goal, set to how active you already are. That's the workout." },
];

export function WholeJob() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 0.85", "center 0.45"] });
  const fill = useTransform(scrollYProgress, [0, 1], [0, 1]);
  const callout = useTransform(scrollYProgress, [0.45, 0.8], [0, 1]);

  return (
    <section id="how" className="mx-auto max-w-[1200px] scroll-mt-24 px-5 py-20 lg:px-10 lg:py-32">
      <Reveal>
        <h2 className="max-w-[14ch] text-balance font-serif text-[clamp(2.3rem,5.6vw,4.6rem)] font-medium leading-[0.98] tracking-[-0.042em]">This is the whole job.</h2>
      </Reveal>

      <div ref={ref} className="mt-12 lg:mt-16">
        <div className="surface-card relative h-16 overflow-hidden rounded-2xl lg:h-24">
          <motion.div className="absolute inset-0 origin-left bg-ink" style={{ scaleX: reduce ? 1 : fill }} />
          <div className="absolute inset-y-0 left-[50%] bg-brand" style={{ width: `${(MINUTES / 1440) * 100}%` }} />
        </div>
        <motion.p
          style={reduce ? undefined : { opacity: callout }}
          className="relative mt-3 border-l-2 border-brand pl-3 text-lg font-semibold leading-snug tracking-[-0.02em] lg:ml-[50%] lg:text-2xl"
        >
          <span className="text-action">{MINUTES} minutes</span> in the kitchen on Day 1.
          <span className="block text-base font-normal tracking-normal text-muted lg:text-lg">Drawn to scale against your full 24 hours.</span>
        </motion.p>
      </div>

      <Stagger className="mt-14 grid gap-8 md:grid-cols-3 lg:mt-20 lg:gap-12">
        {JOB.map((item) => (
          <StaggerItem key={item.title}>
            <p className="text-sm font-bold tracking-[0.12em] text-action">{item.step}</p>
            <h3 className="mt-2 font-serif text-2xl font-medium tracking-[-0.035em]">{item.title}</h3>
            <p className="mt-2 text-lg leading-snug text-muted">{item.text}</p>
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  );
}
