"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AppScreen } from "@/components/layout/AppScreen";
import type { ReadyState } from "@/components/layout/AppScreen";
import { AllergenNote } from "@/components/legal/AllergenNote";
import { EatingOutRescue } from "@/components/meals/EatingOutRescue";
import { FilterPills } from "@/components/meals/FilterPills";
import type { MealFilter } from "@/components/meals/FilterPills";
import { FoodSearch } from "@/components/meals/FoodSearch";
import { heldReview } from "@/components/meals/heldReview";
import { MealLibraryCard } from "@/components/meals/MealLibraryCard";
import { warmMealParts } from "@/components/meals/mealParts";
import { askedView, askForView, hrefForView, MEALS_VIEWS, mootTags, viewFromSearch, viewNamedBy, viewOnArrival, type MealsView } from "@/components/meals/mealsView";
import { MyRecipes } from "@/components/meals/MyRecipes";
import { PillFade } from "@/components/meals/PillFade";
import { warmRecipeParts } from "@/components/meals/recipeParts";
import { ThirtyDayPlan } from "@/components/meals/ThirtyDayPlan";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { useToast } from "@/components/ui/Toast";
import { Heart } from "lucide-react";
import { MEALS } from "@/lib/data/meals";
import { afterIdle } from "@/lib/idle";
import { mealAllowedByPrefs } from "@/lib/logic/foodPrefs";
import { currentDayNumber, eatenSlot, fitsSlot, passesDietFilter, SLOT_LABEL } from "@/lib/plan";
import { useApp } from "@/lib/store";
import type { Eater } from "@/lib/portionCues";
import { onDemand } from "@/lib/ui/onDemand";
import type { Meal, MealTag } from "@/lib/types";

const { OnDemand: MealSheet, warm: warmMealSheet } = onDemand(() => import("@/components/meals/MealSheet").then((mod) => mod.MealSheet));

const TAG_FILTERS: MealTag[] = ["microwave_only", "vegetarian"];

export default function MealsPage() {
  return <AppScreen>{(state) => <Meals state={state} />}</AppScreen>;
}

function Meals({ state }: { state: ReadyState }) {
  // This only ever draws in the browser, after the plan has loaded, so the address is read for the first paint:
  // a link to a view opens on that view, with no flash of the plan first.
  const [view, setView] = useState<MealsView>(() => (typeof window === "undefined" ? "plan" : askedView() ?? viewFromSearch(window.location.search)));
  const pathname = usePathname();
  const held = useSyncExternalStore(heldReview.subscribe, heldReview.get, () => null);
  const shownView = useRef(view);
  const toTop = useRef(false);
  useEffect(() => afterIdle(() => { warmMealParts(); warmMealSheet(); warmRecipeParts(); }), []);
  useEffect(() => { shownView.current = view; });
  // The tab pager keeps this screen alive, so it is not made again when a link elsewhere names one of its views.
  // This runs each time the screen comes back into view and each time the address arrives here, before the paint,
  // so the view that was left never flashes first. "Keep editing" asks for My Recipes while Meals may already be showing.
  useLayoutEffect(() => {
    if (pathname !== "/meals") return;
    const was = shownView.current;
    const next = askedView() ?? viewOnArrival(pathname, window.location.search, was);
    const named = askedView() ?? viewNamedBy(window.location.search);
    if (askedView()) window.history.replaceState(window.history.state, "", hrefForView(next));
    askForView(null);
    if (next !== was) {
      shownView.current = next;
      toTop.current = true;
      setView(next);
    } else if (!named && was !== "plan") {
      // Back by the tab bar: the view is as it was left, so the address says so too and a reload lands here.
      window.history.replaceState(window.history.state, "", hrefForView(was));
    }
  }, [pathname, held]);
  // A view opened by a link starts at its top, not where the last view was left. After the pager has put the
  // screen back where it was, which it does before the paint.
  useEffect(() => {
    if (!toTop.current) return;
    toTop.current = false;
    window.scrollTo(0, 0);
  }, [view]);
  function show(next: MealsView) {
    setView(next);
    // Kept in the address, so a reload or coming back from the import page lands on the same view.
    window.history.replaceState(window.history.state, "", hrefForView(next));
  }
  return (
    <>
      {/* On a narrow or a short phone the stack is drawn closer together, so the first meal is on the first screen. The note keeps its size. */}
      <h1 className="screen-title max-[359px]:-mt-2 [@media(max-height:700px)]:-mt-2">Meals</h1>
      <AllergenNote className="max-[359px]:!mt-1.5 [@media(max-height:700px)]:!mt-1.5" />
      <PillFade tabs className="max-[359px]:!mt-2.5 [@media(max-height:700px)]:!mt-2.5">
        <SlidingPills
          items={MEALS_VIEWS.map((item) => ({ id: item.id, label: item.label }))}
          value={view}
          onChange={show}
          layoutId="meals-mode-switch"
          ariaLabel="Meals views"
          role="tablist"
          scroll
          className="w-full touch-pan-x touch-pan-y overflow-y-hidden sm:!w-fit"
          // The side padding is chosen per width so the bar never ends neatly between two names: a name cut mid-word says there is more.
          itemClassName="min-w-11 px-3.5 text-caption max-[339px]:px-3 min-[340px]:max-[389px]:px-2.5 sm:px-2.5 lg:px-3.5 lg:text-sm"
        />
      </PillFade>
      <div role="tabpanel" aria-label={MEALS_VIEWS.find((item) => item.id === view)?.label} className="space-y-4 max-[359px]:!mt-2 max-[359px]:space-y-2 [@media(max-height:700px)]:!mt-2 [@media(max-height:700px)]:space-y-2">
        {view === "out" ? <EatingOutRescue state={state} /> : view === "plan" ? <ThirtyDayPlan state={state} /> : view === "search" ? <Search state={state} /> : view === "recipes" ? <MyRecipes state={state} /> : <Library state={state} />}
      </div>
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

  const offered = MEALS.filter((m) => mealAllowedByPrefs(m, state.foodDislikes) && (showAll || passesDietFilter(m, diet)));
  const meals = offered.filter(
    (m) =>
      (!filter.slot || fitsSlot(m, filter.slot)) &&
      filter.tags.every((t) => m.tags.includes(t)) &&
      (!filter.favorites || state.favoriteMealIds.includes(m.id)),
  );
  const hidesSome = MEALS.some((m) => !passesDietFilter(m, diet));
  // Turning a filter on can leave nothing to show, and on a small phone that answer starts under the tab bar.
  const empty = useRef<HTMLDivElement>(null);
  const nothing = meals.length === 0;
  const drawn = useRef(false);
  useEffect(() => {
    if (drawn.current && nothing) empty.current?.scrollIntoView({ block: "nearest" });
    drawn.current = true;
  }, [nothing]);

  function handleUse(mealId: string) {
    const eaten = eatenSlot(day, mealId);
    if (eaten) return toast(`You already ate today's ${SLOT_LABEL[eaten].toLowerCase()}.`);
    const undo = app.rememberDay(day.date);
    const slot = app.placeMeal(day.date, mealId);
    if (!slot) {
      toast("Already on today's plan.");
      return;
    }
    toast(`Added as today's ${SLOT_LABEL[slot].toLowerCase()}.`, { actionLabel: "Undo", onAction: undo });
  }
  // One function for all renders, so a heart or a new filter doesn't draw every card again.
  const latestUse = useRef(handleUse);
  useEffect(() => { latestUse.current = handleUse; });
  const onUse = useCallback((mealId: string) => latestUse.current(mealId), []);
  const eater = useMemo(() => ({ dislikes: state.foodDislikes, diet }), [state.foodDislikes, diet]);

  return (
    <>
      <FilterPills
        value={filter}
        onChange={setFilter}
        hiddenTags={mootTags(offered, TAG_FILTERS, filter.tags)}
        trailing={hidesSome && (
          <button
            type="button"
            role="switch"
            aria-checked={showAll}
            onClick={() => setShowAll(!showAll)}
            className="flex min-h-11 w-full items-center justify-between gap-3 px-1 text-left text-sm font-medium sm:w-auto sm:pl-2 sm:pr-0"
          >
            Show all meals
            <span className="switch" aria-hidden />
          </button>
        )}
      />
      {meals.length > 0 && <LibraryCards key={JSON.stringify([filter, showAll])} meals={meals} eater={eater} onUse={onUse} />}
      {nothing && (
        <div ref={empty} className="scroll-mb-[var(--content-bottom)] scroll-mt-20">
        {filter.favorites && state.favoriteMealIds.length === 0 ? (
          <EmptyState
            icon={<Heart size={22} />}
            title="No favorites yet"
            body="Tap the heart on a meal you like. We’ll keep it here, show it first when you swap, and lean toward it in your next plan."
            action={<Button variant="outline" size="md" className="w-full" onClick={() => setFilter({ slot: null, tags: [], favorites: false })}>Browse the meal library</Button>}
          />
        ) : (
          <EmptyState
            title="No meals match those filters"
            body="Try removing a filter to see more options from the library."
            action={<Button variant="outline" size="md" className="w-full" onClick={() => setFilter({ slot: null, tags: [], favorites: false })}>Clear filters</Button>}
          />
        )}
        </div>
      )}
    </>
  );
}

const CARDS_AT_ONCE = 20;
/** Enough to fill a phone or a tablet. The rest come after the tap is answered. */
const FIRST_CARDS = 12;

/** Draws the first cards, and the next ones well before the end of the list is reached. */
function LibraryCards({ meals, eater, onUse }: { meals: Meal[]; eater: Eater; onUse: (mealId: string) => void }) {
  const [count, setCount] = useState(FIRST_CARDS);
  const [openId, setOpenId] = useState<string | null>(null);
  const opened = openId ? meals.find((m) => m.id === openId) : undefined;
  const end = useRef<HTMLDivElement>(null);
  const more = count < meals.length;

  useEffect(() => {
    if (!more || !end.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setCount((n) => n + CARDS_AT_ONCE);
    }, { rootMargin: "1200px 0px" });
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [count, more]);

  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 lg:gap-4 xl:grid-cols-3">
        {meals.slice(0, count).map((m, i) => <MealLibraryCard key={m.id} meal={m} fitsDiet={passesDietFilter(m, eater.diet)} onOpen={setOpenId} priority={i < 4} />)}
      </div>
      {more && <div ref={end} aria-hidden />}
      {opened && <MealSheet meal={opened} fitsDiet={passesDietFilter(opened, eater.diet)} eater={eater} onUse={onUse} onClose={() => setOpenId(null)} />}
    </div>
  );
}
