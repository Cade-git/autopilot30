import { Close } from "@/components/site/Close";
import { DriveThru } from "@/components/site/DriveThru";
import { Hero } from "@/components/site/Hero";
import { SiteNav } from "@/components/site/SiteNav";
import { StallDemo } from "@/components/site/StallDemo";
import { SwapDemo } from "@/components/site/SwapDemo";
import { WholeJob } from "@/components/site/WholeJob";
import type { FirstMeals } from "@/components/site/SwapDemo";
import type { StallSample } from "@/components/site/StallDemo";
import { business } from "@/lib/server/business";
import { getCheckIn } from "@/lib/checkin";
import { createStalledDemoState } from "@/lib/demoSeed";
import { generatePlan, getMeal } from "@/lib/plan";
import type { DietPreference, MealSlot } from "@/lib/types";
import { kgToLb } from "@/lib/units";
import "@/components/site/site.css";

const dayOne = (dietPreference: DietPreference) =>
  generatePlan({ dietPreference, mealsPerDay: 3, startDate: "2027-01-01" })[0].meals;

const DIETS: DietPreference[] = ["standard", "no_pork", "vegetarian", "microwave_only"];
const FIRST_MEALS = Object.fromEntries(
  DIETS.map((d) => [d, Object.fromEntries(dayOne(d).map((m) => [m.slot, m.mealId])) as Record<MealSlot, string>]),
) as FirstMeals;
const MINUTES = dayOne("standard").reduce((sum, m) => sum + getMeal(m.mealId).prepMinutes, 0);

function stallSample(): StallSample {
  const today = "2027-01-16";
  const s = createStalledDemoState(today);
  return {
    checkIn: getCheckIn({ ...s, profile: s.profile!, targets: s.targets! }, today)!,
    tomorrow: s.plan.find((d) => d.date > today)!,
    weightsLb: Object.values(s.logs).map((l) => kgToLb(l.weightKg!)),
  };
}
const STALL = stallSample();

export default function LandingPage() {
  return (
    <div id="top">
      <SiteNav />
      <main>
        <Hero />
        <WholeJob minutes={MINUTES} />
        <SwapDemo firstMeals={FIRST_MEALS} />
        <DriveThru />
        <StallDemo sample={STALL} />
        <Close legal={business() !== null} />
      </main>
    </div>
  );
}
