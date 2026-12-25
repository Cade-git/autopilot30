import { Check, Flame } from "lucide-react";
import { MEALS } from "@/lib/data/meals";
import { Ctas } from "./Ctas";

export function Hero() {
  return (
    <section className="px-4 pt-4">
      <span className="inline-block rounded-full bg-brand-tint px-3 py-1.5 text-sm font-semibold text-emerald-700">2027 New Year Reset</span>
      <h1 className="mt-4 text-balance text-[32px] font-extrabold leading-[1.1] tracking-tight">
        No gym. No macro counting. Just follow the screen for 30 days.
      </h1>
      <p className="mb-6 mt-3 text-muted">
        Answer a 30-second quiz. Get your meals, grocery list, and step goal on autopilot.
      </p>
      <Ctas />
      <PhoneMockup />
    </section>
  );
}

/** A picture of the Today screen, so it is hidden from screen readers. */
function PhoneMockup() {
  const meals = ["m01", "m07", "m14"].map((id) => MEALS.find((m) => m.id === id)!);
  return (
    <div aria-hidden className="mt-8 h-[400px] overflow-hidden rounded-card bg-brand-tint px-8 pt-8">
      <div className="mx-auto max-w-[290px] rounded-[36px] border-[7px] border-ink bg-canvas p-3 pb-10 shadow-phone">
        <div className="mx-auto mb-3 h-4 w-20 rounded-full bg-ink" />
        <div className="flex items-center justify-between">
          <p className="font-bold">Day 7 of 30</p>
          <p className="flex items-center gap-1 text-xs font-semibold text-streak-dark">
            <Flame size={14} className="fill-streak text-streak" /> 3-day streak
          </p>
        </div>
        <div className="mt-2 h-1.5 rounded-full bg-line"><div className="h-full w-[23%] rounded-full bg-streak" /></div>
        <div className="mt-3 space-y-2 rounded-control border border-line bg-white p-3">
          {[["Meals", true], ["Steps · 8,000", true], ["Morning weigh-in", false]].map(([label, done]) => (
            <p key={String(label)} className="flex items-center gap-2 text-xs font-medium">
              <span className={`grid size-5 place-items-center rounded-full border-2 ${done ? "border-brand bg-brand text-white" : "border-slate-300"}`}>
                {done && <Check size={11} strokeWidth={4} />}
              </span>
              {label}
            </p>
          ))}
        </div>
        {meals.map((m) => (
          <div key={m.id} className="mt-2 rounded-control border border-line bg-white p-3">
            <p className="text-[13px] font-semibold">{m.emoji} {m.name}</p>
            <p className="mt-0.5 text-xs text-muted">{m.prepMinutes} min · {m.calories} kcal · {m.proteinG} g protein</p>
          </div>
        ))}
      </div>
    </div>
  );
}
