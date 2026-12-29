"use client";

import { useEffect, useState } from "react";
import { AppScreen } from "@/components/layout/AppScreen";
import type { ReadyState } from "@/components/layout/AppScreen";
import { AllergenNote } from "@/components/legal/AllergenNote";
import { EatingOutRescue } from "@/components/meals/EatingOutRescue";
import { FilterPills } from "@/components/meals/FilterPills";
import type { MealFilter } from "@/components/meals/FilterPills";
import { FoodSearch } from "@/components/meals/FoodSearch";
import { MealLibraryCard } from "@/components/meals/MealLibraryCard";
import { MyRecipes } from "@/components/meals/MyRecipes";
import { ThirtyDayPlan } from "@/components/meals/ThirtyDayPlan";
import { CycleCompleteBanner } from "@/components/plan/CycleCompleteBanner";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { useToast } from "@/components/ui/Toast";
import { Heart } from "lucide-react";
import { MEALS } from "@/lib/data/meals";
import { mealAllowedByPrefs } from "@/lib/logic/foodPrefs";
import { currentDayNumber, fitsSlot, passesDietFilter, SLOT_LABEL } from "@/lib/plan";
import { useApp } from "@/lib/store";

const TABS = [
  { id: "plan", label: "30-Day Plan" },
  { id: "library", label: "Meal Library" },
  { id: "search", label: "Food Search" },
  { id: "recipes", label: "My Recipes" },
] as const;

const MODE_PILLS = [
  ...TABS,
  { id: "out", label: "Eating-Out Rescue" },
] as const;

export default function MealsPage() {
  return <AppScreen>{(state) => <Meals state={state} />}</AppScreen>;
}

function Meals({ state }: { state: ReadyState }) {
  const app = useApp();
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("plan");
  const [fastFood, setFastFood] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("eatingOut") === "1") setFastFood(true);
    if (params.get("tab") === "recipes") setTab("recipes");
  }, []);
  return (
    <>
      <h1 className="screen-title">Meals</h1>
      <AllergenNote />
      {tab === "plan" && !fastFood && <CycleCompleteBanner state={state} today={app.today} />}
      <SlidingPills
        items={MODE_PILLS.map((item) => ({ id: item.id, label: item.label }))}
        value={fastFood ? "out" : tab}
        onChange={(id) => {
          if (id === "out") {
            setFastFood(true);
            return;
          }
          setTab(id);
          setFastFood(false);
        }}
        layoutId="meals-mode-switch"
        ariaLabel="Meals views"
        role="tablist"
        scroll
        className="w-full touch-pan-x touch-pan-y overflow-y-hidden"
        itemClassName="min-w-11 px-3.5 text-[13px] sm:text-sm"
      />
      {fastFood ? <EatingOutRescue state={state} /> : tab === "plan" ? <ThirtyDayPlan state={state} /> : tab === "search" ? <Search state={state} /> : tab === "recipes" ? <MyRecipes state={state} /> : <Library state={state} />}
    </>
  );
}

function Search({ state }: { state: ReadyState }) {
  const app = useApp();
  const day = state.plan[currentDayNumber(state.profile.startDate, app.today) - 1];
  return <FoodSearch date={day.date} />;
}

function Library({ state }: { state: ReadyState }) {
  const app = useApp();
  const toast = useToast();
  const diet = state.profile.dietPreference;
  const day = state.plan[currentDayNumber(state.profile.startDate, app.today) - 1];
  const [filter, setFilter] = useState<MealFilter>({ slot: null, tags: [], favorites: false });
  const [showAll, setShowAll] = useState(false);

  const meals = MEALS.filter(
    (m) =>
      mealAllowedByPrefs(m, state.foodDislikes) &&
      (showAll || passesDietFilter(m, diet)) &&
      (!filter.slot || fitsSlot(m, filter.slot)) &&
      filter.tags.every((t) => m.tags.includes(t)) &&
      (!filter.favorites || state.favoriteMealIds.includes(m.id)),
  );
  const hidesSome = MEALS.some((m) => !passesDietFilter(m, diet));

  function handleUse(mealId: string) {
    const before = day.meals.map((meal) => ({
      slot: meal.slot,
      mealId: meal.mealId,
      swapCount: meal.swapCount,
      eaten: meal.eaten,
      fastFoodOrderId: meal.fastFoodOrderId,
    }));
    const slot = app.placeMeal(day.date, mealId);
    if (!slot) {
      toast("Already on today's plan.");
      return;
    }
    const prior = before.find((meal) => meal.slot === slot);
    toast(`Added as today's ${SLOT_LABEL[slot].toLowerCase()}.`, prior ? {
      actionLabel: "Undo",
      onAction: () => app.restorePlannedMeal(day.date, slot, prior),
    } : undefined);
  }

  return (
    <>
      <FilterPills value={filter} onChange={setFilter} />
      {hidesSome && (
        <label className="flex min-h-11 max-w-md cursor-pointer items-center justify-between text-sm font-medium">
          Show all meals
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} className="size-11 accent-accent" />
        </label>
      )}
      <div className="grid gap-3 md:grid-cols-2 lg:gap-4 xl:grid-cols-3">
        {meals.map((m, i) => <MealLibraryCard key={m.id} meal={m} fitsDiet={passesDietFilter(m, diet)} onUse={() => handleUse(m.id)} priority={i < 4} />)}
      </div>
      {!meals.length && (
        filter.favorites && state.favoriteMealIds.length === 0 ? (
          <EmptyState
            icon={<Heart size={22} />}
            title="No favorites yet"
            body="Tap the heart on a meal you like. We’ll keep it here and lean toward it in later days."
            action={<Button variant="outline" size="md" className="w-full" onClick={() => setFilter({ slot: null, tags: [], favorites: false })}>Browse the meal library</Button>}
          />
        ) : (
          <EmptyState
            title="No meals match those filters"
            body="Try removing a filter to see more options from the library."
            action={<Button variant="outline" size="md" className="w-full" onClick={() => setFilter({ slot: null, tags: [], favorites: false })}>Clear filters</Button>}
          />
        )
      )}
    </>
  );
}
