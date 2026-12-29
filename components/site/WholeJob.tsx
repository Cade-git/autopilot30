import "@/lib/data/sampleLibrary";
import { APP_NAME } from "@/lib/config";
import { generatePlan, getMeal } from "@/lib/plan";
import { Reveal, Stagger, StaggerItem } from "./Reveal";

const DAY_ONE = generatePlan({ dietPreference: "everything", mealsPerDay: 3, startDate: "2027-01-01" })[0].meals.map((m) => getMeal(m.mealId));
const MINUTES = DAY_ONE.reduce((sum, m) => sum + m.prepMinutes, 0);
const DAY_SHARE = Math.max(4, (MINUTES / 1440) * 100);

const JOB = [
  { step: "01", title: "Eat what's on the screen", text: "Breakfast, lunch, dinner, and a snack are already picked and sized. Tap each one when you've eaten it. No weighing food and no macro math." },
  { step: "02", title: "Shop the list it wrote", text: "Your grocery list is already built from those meals. Swap a dish and the list updates itself." },
  { step: "03", title: "Walk the step goal", text: "One walking target, set to how active you already are. Already lift? Keep going — workouts stay optional." },
];

export function WholeJob() {
  return (
    <section id="how" className="mx-auto max-w-[1200px] scroll-mt-24 px-5 py-20 lg:px-10 lg:py-32">
      <Reveal>
        <h2 className="max-w-[16ch] text-balance font-serif text-[clamp(2.3rem,5.6vw,4.6rem)] font-medium leading-[0.98] tracking-[-0.042em]">
          Here's what to eat. Here's what to do.
        </h2>
        <p className="mt-4 max-w-[38rem] text-lg leading-snug text-muted lg:text-xl">
          {APP_NAME} does the planning. No food diary · Simple daily meals · Walks + optional workouts. Walk at home or keep going to the gym.
        </p>
      </Reveal>

      <div className="surface-card mt-12 rounded-2xl p-5 lg:mt-16 lg:p-7">
        <div className="flex items-center justify-between gap-3 text-sm font-semibold">
          <span>Day 1 in the kitchen</span>
          <span className="tabular-nums text-action">{MINUTES} min</span>
        </div>
        <div className="relative mt-3 h-3 overflow-hidden rounded-full bg-inset" aria-hidden>
          <div className="absolute inset-y-0 left-0 rounded-full bg-action" style={{ width: `${DAY_SHARE}%` }} />
        </div>
        <p className="mt-3 text-base leading-snug text-muted">
          Drawn to scale against a full 24 hours. The rest of the day is already decided for you.
        </p>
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
