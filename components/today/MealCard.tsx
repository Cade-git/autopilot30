"use client";

import { Check, ChevronDown, RefreshCw } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "@/components/ui/motion";
import { useState, type MouseEvent, type ReactNode } from "react";
import { Plates } from "@/components/household/Plates";
import { Dish } from "@/components/meals/Dish";
import { BatchPill } from "@/components/meals/BatchPill";
import { FavoriteMealButton } from "@/components/meals/FavoriteMealButton";
import { MealDetails } from "@/components/meals/MealDetails";
import { TasteButtons } from "@/components/meals/TasteButtons";
import { YourRecipeBadge } from "@/components/meals/RecipePlanControl";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CheckCircle } from "@/components/ui/CheckCircle";
import { Collapse } from "@/components/ui/Collapse";
import { spring } from "@/components/ui/springs";
import { getFastFood } from "@/lib/data/fastFood";
import { isCustomRecipeId } from "@/lib/logic/customRecipes";
import { timeToMake } from "@/lib/mealTime";
import { isEstimateId } from "@/lib/offPlan";
import { getMeal, SLOT_LABEL } from "@/lib/plan";
import type { PairSplit } from "@/lib/batch";
import type { MealTable } from "@/lib/household";
import type { Eater } from "@/lib/portionCues";
import type { SlotPortion } from "@/lib/portions";
import type { PlannedMeal } from "@/lib/types";
import { OrderIcon } from "./OrderIcon";
import { HERO_NAME_CLASS, heroNameSize, recipeEndScrollTop, topBarBottom } from "./todayLayout";

interface Props {
  planned: PlannedMeal;
  size: SlotPortion;
  /** Calories this meal is meant to supply today. */
  slotBudgetKcal?: number;
  /** For a dinner that is tomorrow's lunch too. */
  pair?: PairSplit;
  eater: Eater;
  /** Left out for a day that is over. */
  onSwap?: () => void;
  onToggleEaten: () => void;
  onSomethingElse: () => void;
  onUsePlanned: () => void;
  /** Everybody who eats this meal. */
  table?: MealTable | null;
  /** Shown under the meal, above the buttons. */
  note?: ReactNode;
  /** The rest of the day was resized to fit what they ate, so a lighter meal leaves nothing to make up for. */
  dayAdjusted?: boolean;
}

/**
 * The note on a leftover lunch is too long for one line on a phone. A small label that wraps turns into a tinted block,
 * so there it is plain caption text, like the refrigerate line. The words are BatchPill's.
 */
const BATCH_PILL_FIT: Record<NonNullable<PlannedMeal["batchRole"]>, string> = {
  cook: "",
  leftover: "max-sm:[&>span>span]:text-balance max-sm:[&>span>span]:rounded-none max-sm:[&>span>span]:bg-transparent max-sm:[&>span>span]:p-0 max-sm:[&>span>span]:font-medium max-sm:[&>span>span]:text-ink",
};

/**
 * On a short phone the note for a meal cooked twice goes to the end of the card, after the quiet actions, so those
 * stay at one height for every meal and clear of the tab bar. It keeps its place in the reading order.
 */
const BATCH_NOTE_PLACE = "mt-3 [@media(max-height:739px)_and_(max-width:1023px)]:order-last [@media(max-height:739px)_and_(max-width:1023px)]:mb-3 [@media(max-height:739px)_and_(max-width:1023px)]:mt-1.5";

/** Focus comes here when the meal before it is done. */
export const MEAL_HEADING_ID = "meal-now";

/** The meal to act on now: one big action, two quiet ones. */
export function MealCard({ planned, size, slotBudgetKcal, pair, eater, onSwap, onToggleEaten, onSomethingElse, onUsePlanned, note, dayAdjusted = false, table }: Props) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const meal = getMeal(planned.mealId);
  const order = planned.fastFoodOrderId ? getFastFood(planned.fastFoodOrderId) : undefined;

  /** One of the three sizes they can pick: a guess at a meal, wherever it was eaten. */
  const estimate = isEstimateId(planned.fastFoodOrderId);

  /** Closes the recipe from its end and brings the top of the card, with Mark Eaten, back under the top bar. */
  function hideFromEnd(event: MouseEvent<HTMLButtonElement>) {
    const card = event.currentTarget.closest("[data-meal-card]");
    if (!card) return setOpen(false);
    // At once, before the recipe starts to close: a glide would be cut short as the page gets shorter under it.
    const top = recipeEndScrollTop(card.getBoundingClientRect().top, window.scrollY, topBarBottom());
    if (top !== null) window.scrollTo({ top, behavior: "instant" });
    setOpen(false);
    // The button they were on is gone with the recipe: whoever was on it goes to the one that opens it again.
    card.querySelector<HTMLButtonElement>("[data-recipe-toggle]")?.focus({ preventScroll: true });
  }

  const quiet = "inline-flex min-h-11 items-center gap-1.5 rounded-full px-1 text-sm font-semibold transition-transform duration-press active:scale-[0.978]";

  return (
    <Card data-meal-card="" className="flex flex-col !p-4 !pb-1.5 min-[360px]:!p-5 min-[360px]:!pb-1.5">
      <div className="-mr-2 -mt-4 flex min-h-11 items-center justify-between gap-2 min-[360px]:-mt-1.5">
        <p className="text-sm font-semibold text-muted">
          <span className="text-ink">{SLOT_LABEL[planned.slot]}</span>{!estimate && <> · {order ? "eating out" : table ? (table.cook ? `${table.cook} cooks for ${table.count}` : `cook for ${table.count}`) : "1 plate"}</>}
        </p>
        <span className="flex items-center gap-1">
          {!order && <YourRecipeBadge mealId={meal.id} />}
          {!order && <FavoriteMealButton mealId={meal.id} name={meal.name} />}
        </span>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {order ? (
          <motion.div
            key={order.id}
            initial={reduce ? false : { opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? undefined : { opacity: 0, y: -8, scale: 0.98 }}
            transition={spring}
            className="mt-1"
          >
            <h3 id={MEAL_HEADING_ID} tabIndex={-1} className="font-serif text-2xl font-medium tracking-[-0.035em] outline-none">{order.chain}</h3>
            <p className="mt-1 text-callout">{order.order}</p>
            <p className="mt-2 text-sm tabular-nums text-muted"><span className="whitespace-nowrap">approx. {order.calories} kcal</span> <span className="whitespace-nowrap">· {order.proteinG} g protein</span></p>
            {order.tip && <p className="mt-1 text-balance text-caption text-muted">{!estimate && "Tip: "}{order.tip}</p>}
            {!dayAdjusted && size.shortfallKcal >= 100 && (
              <p className="mt-3 rounded-control bg-inset p-3 text-sm text-muted">
                This is about {Math.round(size.shortfallKcal / 10) * 10} kcal lighter than your planned {SLOT_LABEL[planned.slot].toLowerCase()}.
                Add a snack to stay on plan.
              </p>
            )}
          </motion.div>
        ) : (
          <motion.div
            key={meal.id}
            initial={reduce ? false : { opacity: 0, rotate: -4, scale: 0.96 }}
            animate={{ opacity: 1, rotate: 0, scale: 1 }}
            exit={reduce ? undefined : { opacity: 0, rotate: 4, scale: 0.96 }}
            transition={spring}
            className="max-[359px]:-mt-2"
          >
            {/* One height for every meal, so the button under it does not move from meal to meal. */}
            <div data-meal-head="" className="flex min-h-[104px] items-center gap-3 min-[360px]:min-h-32 min-[360px]:gap-4 sm:min-h-40 sm:gap-5 lg:min-h-44">
              <Dish meal={meal} className="size-24 min-[360px]:size-32 sm:size-40 lg:size-44" priority />
              <div className="min-w-0">
                <h3 id={MEAL_HEADING_ID} tabIndex={-1} className={`text-balance break-words font-serif font-medium leading-[1.12] tracking-[-0.035em] outline-none min-[360px]:leading-[1.12] sm:leading-[1.12] ${HERO_NAME_CLASS[heroNameSize(meal.name)]}`}>{meal.name}</h3>
                {/* A leftover is cooked already: only the reheating line under it applies. */}
                {planned.batchRole !== "leftover" && (
                  <p className="mt-1 text-sm text-ink/80 min-[360px]:mt-2">
                    {/* A new line starts after the comma, never inside "3 hr 15 min". */}
                    {timeToMake(meal).split(", ").map((part, i, all) => (
                      <span key={part}>{i > 0 && " "}<span className="inline-block">{part}{i < all.length - 1 && ","}</span></span>
                    ))}
                  </p>
                )}
                <p className="text-caption tabular-nums text-muted"><span className="whitespace-nowrap">{Math.round(meal.calories * size.portion)} kcal</span> <span className="whitespace-nowrap">· {Math.round(meal.proteinG * size.portion)} g protein</span></p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* The one main action sits right under the meal, above everything that can grow. */}
      <Button className="mt-1.5 shrink-0 max-[359px]:!min-h-12 min-[360px]:mt-3" variant={planned.eaten ? "outline" : "primary"} aria-pressed={planned.eaten} onClick={onToggleEaten}>
        <Check size={20} strokeWidth={2.75} aria-hidden /> {planned.eaten ? "Eaten" : "Mark Eaten"}
      </Button>
      {!order && planned.batchRole && <p className={`${BATCH_NOTE_PLACE} ${BATCH_PILL_FIT[planned.batchRole]}`}><BatchPill role={planned.batchRole} table={table} /></p>}
      {!order && table && <Plates table={table} portion={size.portion} />}
      {note && <div className="mt-2 empty:hidden">{note}</div>}
      {!order && (
        <>
          <div className="flex shrink-0 items-center justify-between gap-2 min-[360px]:mt-1">
            <button type="button" data-recipe-toggle="" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 items-center gap-1 text-body-sm font-semibold text-action">
              {open ? "Hide recipe" : "How to make it"}
              <ChevronDown size={18} className={`transition-transform duration-fast ${open ? "rotate-180" : ""}`} aria-hidden />
            </button>
            {!open && <span className="-mr-2 flex shrink-0"><TasteButtons mealId={meal.id} name={meal.name} onSwap={onSwap} /></span>}
          </div>
          <Collapse open={open}>
            <div><MealDetails key={`${planned.batchRole ?? "single"}-${table?.count ?? 1}`} table={table} meal={meal} portion={size.portion} batchRole={planned.batchRole} slotBudgetKcal={slotBudgetKcal} pair={pair} eater={eater} /></div>
            <div className="mt-4"><TasteButtons words mealId={meal.id} name={meal.name} /></div>
            {/* After cooking, the reader is at the end of the recipe: one tap puts it away and brings Mark Eaten back. */}
            <button type="button" data-recipe-end="" onClick={hideFromEnd} className="mb-1 mt-1 flex min-h-11 items-center gap-1 text-body-sm font-semibold text-action">
              Hide recipe
              <ChevronDown size={18} className="rotate-180" aria-hidden />
            </button>
          </Collapse>
        </>
      )}
      <div className={`border-t border-line min-[360px]:pt-1 ${order ? "mt-3" : ""}`}>
        {/* Pulled out by the buttons' own padding, so their words line up with the card's edge. */}
        <div className="-mx-1 flex flex-wrap items-center justify-between gap-x-2">
          {order ? (
            <button type="button" onClick={onUsePlanned} className={`${quiet} text-ink`}>My planned meal</button>
          ) : (
            onSwap && <button type="button" onClick={onSwap} className={`${quiet} text-ink`}><RefreshCw size={16} strokeWidth={1.75} className="text-muted" aria-hidden /> Swap Meal</button>
          )}
          <button type="button" onClick={onSomethingElse} className={`${quiet} text-muted`}>{order ? "Change it" : "I ate something else"}</button>
        </div>
      </div>
    </Card>
  );
}

/** Every other meal of the day, one line each. */
export function MealRow({ planned, onOpen, onToggleEaten, onUndo, note, table }: { planned: PlannedMeal; table?: MealTable | null; onOpen: () => void; onToggleEaten: () => void; /** For a meal that was not the planned one: puts the planned one back. Takes the heart's place. */ onUndo?: () => void; note?: ReactNode }) {
  const meal = getMeal(planned.mealId);
  const order = planned.fastFoodOrderId ? getFastFood(planned.fastFoodOrderId) : undefined;
  const name = order ? order.chain : meal.name;
  const batch = !order && planned.batchRole;
  return (
    <li className="relative grid min-h-[76px] grid-cols-[auto_minmax(0,1fr)_auto] content-center items-center py-2 [&:has([data-row-notes]:not(:empty))>[data-row-photo]]:row-span-2 [&:has([data-row-notes]:not(:empty))>[data-row-photo]]:self-start">
      {/* Beside both lines of a row that has a second line. It is decoration: the name is in the button next to it. */}
      <span data-row-photo="" className="mr-2 flex min-[360px]:mr-3.5">
        {order ? (
          <span className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface text-muted min-[360px]:size-14"><OrderIcon orderId={planned.fastFoodOrderId} size={22} /></span>
        ) : (
          <Dish meal={meal} decorative className="size-10 min-[360px]:size-14" />
        )}
      </span>
      {/* The whole row opens the meal, the photo and the second line too: the button's own area is stretched over the row. */}
      <button type="button" onClick={onOpen} className={`min-h-11 min-w-0 text-left after:absolute after:inset-0 after:content-[''] ${planned.eaten ? "text-muted" : ""}`}>
        <span className="block text-sm text-muted">{SLOT_LABEL[planned.slot]}{table && <> · {table.cook ? `${table.cook} cooks` : `for ${table.count}`}</>}{!order && isCustomRecipeId(meal.id) && <> · <span className="font-medium text-link">Your recipe</span></>}</span>
        <span className="block font-semibold leading-snug tracking-[-0.015em] max-[359px]:text-sm max-[359px]:leading-snug">{name}</span>
      </button>
      <span className="relative z-[1] flex items-center min-[360px]:gap-1">
        {onUndo ? (
          <button type="button" onClick={onUndo} aria-label={`Undo: put your planned ${SLOT_LABEL[planned.slot].toLowerCase()} back`} className="min-h-11 min-w-11 shrink-0 rounded-full px-2 text-body-sm font-semibold text-link transition-transform duration-press active:scale-[0.978]">Undo</button>
        ) : (
          !order && <FavoriteMealButton mealId={meal.id} name={meal.name} />
        )}
        <button type="button" aria-pressed={planned.eaten} aria-label={`${name} eaten`} onClick={onToggleEaten} className="-mr-2 grid size-11 shrink-0 place-items-center min-[360px]:size-12">
          <CheckCircle done={planned.eaten} />
        </button>
      </span>
      {/* From the name's left edge to the row's right edge, under the heart and the check too, so the lines stay few.
          A note that has nothing to say draws nothing, and then this line takes no room. */}
      {(batch || note) && (
        <div data-row-notes="" className="col-span-2 col-start-2 pt-0.5 empty:hidden">
          {batch && <span className={`block ${BATCH_PILL_FIT[batch]}`}><BatchPill role={batch} table={table} /></span>}
          {note}
        </div>
      )}
    </li>
  );
}
