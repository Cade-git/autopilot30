"use client";

import { useRef } from "react";
import { useScrollProgress } from "./useScrollProgress";

const jobs = (minutes: number) => [
  { title: "Step on the scale", text: "Type in one number. We show the 7-day trend, so one salty dinner doesn't ruin your morning." },
  { title: "Eat what's on the screen", text: `Four things on Day 1, ${minutes} minutes of making them in total. Tick them off as you go.` },
  { title: "Go for a walk", text: "One step goal, set to how active you already are. That's the workout." },
];

export function WholeJob({ minutes }: { minutes: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useScrollProgress(ref, "passing");
  return (
    <section id="how" className="scroll-mt-16 bg-white">
      <div className="mx-auto max-w-[1200px] px-5 py-24 lg:px-10 lg:py-32">
      <h2 className="max-w-[14ch] text-balance text-[clamp(2.4rem,5.6vw,4.8rem)] font-bold leading-[0.98] tracking-[-0.042em]">This is the whole job.</h2>

      <div ref={ref} className="day-strip mt-14 lg:mt-20">
        <div className="relative h-16 overflow-hidden rounded-2xl bg-canvas lg:h-24">
          <div className="day-fill absolute inset-0 bg-ink" />
          <div className="absolute inset-y-0 left-[50%] bg-brand" style={{ width: `${(minutes / 1440) * 100}%` }} />
        </div>
        <div className="day-callout relative mt-3 pl-[50%]">
          <p className="border-l-2 border-brand pl-3 text-lg font-semibold leading-snug tracking-[-0.02em] lg:text-2xl">
            <span className="text-action">{minutes} minutes</span> in the kitchen on Day 1.
            <span className="block text-base font-normal tracking-normal text-muted lg:text-lg">Drawn to scale against your full 24 hours.</span>
          </p>
        </div>
      </div>

      <ol className="mt-16 grid gap-10 md:grid-cols-3 lg:mt-24 lg:gap-16">
        {jobs(minutes).map((j) => (
          <li key={j.title}>
            <h3 className="text-2xl font-bold tracking-[-0.035em]">{j.title}</h3>
            <p className="mt-2 text-lg leading-snug text-muted">{j.text}</p>
          </li>
        ))}
      </ol>
      </div>
    </section>
  );
}
