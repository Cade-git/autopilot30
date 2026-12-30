"use client";

import { Check, ChevronLeft, ChevronRight, Share, ShoppingCart, Users, type LucideIcon } from "lucide-react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AisleGroup } from "@/components/groceries/AisleGroup";
import { PantryStaples } from "@/components/groceries/PantryStaples";
import { SundayPrepTips } from "@/components/groceries/SundayPrepTips";
import { useHouseholdWatch } from "@/components/household/HouseholdScreen";
import { SharedWeek, weekFor } from "@/components/household/SharedLists";
import { AppScreen } from "@/components/layout/AppScreen";
import type { ReadyState } from "@/components/layout/AppScreen";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { gentle, softSpring } from "@/components/ui/springs";
import { useToast } from "@/components/ui/Toast";
import { addDays, formatShortDate } from "@/lib/dates";
import { isDemo } from "@/lib/demo";
import { DATES_NOTE } from "@/lib/freshness";
import { householdSize } from "@/lib/household";
import { COOK } from "@/lib/householdView";
import { AISLES, recipesToCheck, splitPantryStaples, WEEK_COUNT, weekRange } from "@/lib/groceries";
import { freezeTip, groceryItems } from "@/lib/kitchen";
import { currentDayNumber } from "@/lib/plan";
import { groceryWeekToOpen, nextShopWeek, weekFromParam } from "@/lib/planView";
import { shareOrCopy } from "@/lib/sharePlan";
import { sundayPrepTips } from "@/lib/sundayPrep";
import { useApp } from "@/lib/store";
import { formatGroceryQty } from "@/lib/units";

export default function GroceriesPage() {
  return <AppScreen>{(state) => (state.sharedDinners ? <MemberGroceries state={state} /> : <Groceries state={state} />)}</AppScreen>;
}

/** Somebody who joined a household: the shared list first, their own meals beside it. */
function MemberGroceries({ state }: { state: ReadyState }) {
  const { household } = useApp();
  const [mine, setMine] = useState(false);
  const [later, setLater] = useState(false);
  useHouseholdWatch();
  const view = household && household !== "not_ready" ? household : null;
  const cook = view?.lists.find((l) => l.who === COOK);
  const week = cook?.weeks[later ? 1 : 0] ?? cook?.weeks[0];
  return (
    <>
      <SlidingPills items={[{ id: "shared", label: "Shared list" }, { id: "mine", label: "My other meals" }]} value={mine ? "mine" : "shared"} onChange={(id) => setMine(id === "mine")} layoutId="whose-groceries" ariaLabel="Which list" role="group" className="w-full" itemClassName="min-w-0 px-2 text-sm" />
      {mine ? <Groceries state={state} /> : !cook || !week ? (
        <Card><p className="text-muted">{view ? `${view.cookName} has no list yet. It shows up here as soon as there is one.` : "Getting the shared list…"}</p></Card>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <div>
              <h1 className="screen-title">Shared list</h1>
              <p className="mt-1 text-sm font-medium text-muted">{formatShortDate(week.from)} to {formatShortDate(week.to)} · {week.items.filter((i) => i.checked).length} of {week.items.length} items</p>
            </div>
            {cook.weeks.length > 1 && <Button variant="outline" size="md" onClick={() => setLater(!later)}>{later ? "This week" : "Next week"}</Button>}
          </div>
          <p className="text-sm text-muted">Everything {view!.cookName} buys for the household. Check it off and {view!.cookName} sees it.</p>
          <SharedWeek key={week.week} list={cook} week={week} byAisle />
          {view!.lists.filter((l) => l !== cook).map((list) => {
            const theirs = weekFor(list, week.from, week.to);
            return theirs && <SharedWeek key={list.who} list={list} week={theirs} />;
          })}
        </>
      )}
    </>
  );
}

function Groceries({ state }: { state: ReadyState }) {
  const app = useApp();
  const toast = useToast();
  const currentDay = currentDayNumber(state.profile.startDate, app.today);
  const next = nextShopWeek(currentDay);
  const [week, setWeek] = useState(() => {
    if (next === null) return groceryWeekToOpen(currentDay, 0);
    return groceryWeekToOpen(currentDay, splitPantryStaples(groceryItems(state, next - 1, app.today)).mains.filter((item) => !item.checked).length);
  });
  const [hideChecked, setHideChecked] = useState(false);
  const reduce = useReducedMotion();
  useHouseholdWatch();
  const size = householdSize(state);
  const others = !state.sharedDinners && app.household && app.household !== "not_ready" ? app.household.lists : [];

  // The Sunday reminder opens the week it talks about.
  useEffect(() => {
    const asked = weekFromParam(new URLSearchParams(window.location.search).get("week"));
    if (asked !== null) setWeek(asked);
  }, []);
  const listRef = useRef<HTMLDivElement>(null);
  const filterRef = useRef<HTMLButtonElement>(null);

  const items = groceryItems(state, week, app.today);
  const { mains, staples } = splitPantryStaples(items);
  const collected = items.filter((i) => i.checked);
  const checked = collected.length;
  const visibleMains = hideChecked ? mains.filter((i) => !i.checked) : mains;
  const visibleStaples = hideChecked ? staples.filter((i) => !i.checked) : staples;
  const { from, to } = weekRange(week);
  const prepTips = sundayPrepTips(state.plan, week);
  const toCheck = recipesToCheck(state.plan, week);
  const arrow = "press grid size-11 place-items-center rounded-full text-ink disabled:opacity-25";

  function onToggle(key: string) {
    // A keyboard user should be able to continue down the list as rows move.
    const focused = document.activeElement;
    if (focused instanceof HTMLButtonElement && focused.matches('[role="checkbox"]:focus-visible') && listRef.current) {
      const rows = Array.from(listRef.current.querySelectorAll<HTMLButtonElement>('li:not([inert]) [role="checkbox"]'));
      const index = rows.indexOf(focused);
      const next = rows[index + 1] ?? rows[index - 1] ?? listRef.current.querySelector<HTMLButtonElement>('h2 button[aria-expanded="false"]');
      (next ?? filterRef.current)?.focus();
    }
    const item = items.find((i) => i.key === key);
    app.toggleGrocery(week, key);
    const tip = item && !item.checked ? freezeTip(state, item, app.today) : null;
    if (tip) {
      toast(`${tip.some ? "Freeze what you won't cook in 2 days" : "Freeze this"}, we'll remind you to thaw it the day before. ${DATES_NOTE}`, {
        actionLabel: "I froze it",
        onAction: () => app.freezeFood(tip.key),
      }, { durationMs: 14_000 });
    }
  }

  function finishShopping() {
    const count = app.doneShopping(week);
    toast(`All set. ${count} ${count === 1 ? "item is" : "items are"} in your kitchen.`);
  }

  // Collapsing Got it only changes the presentation. The explicit Hide checked
  // filter still determines whether the shared list includes collected items.
  const groups = AISLES.map(({ id, label }) => ({
    id,
    label,
    items: visibleMains.filter((item) => item.aisle === id),
  }));
  const aisles = groups.map((group) => group.items.length > 0 && (
    <AisleGroup key={group.id} label={group.label} items={group.items.filter((item) => !item.checked)} onToggle={onToggle} />
  ));

  async function copyList() {
    const aisleText = groups.map(({ label, items }) => {
      const lines = items.map((i) => `- ${i.name} — ${formatGroceryQty(i.qty, i.unit, i.name)}`);
      return lines.length ? [label, ...lines].join("\n") : "";
    }).filter(Boolean);
    const stapleText = visibleStaples.length
      ? ["Pantry staples", ...visibleStaples.map((i) => `- ${i.name} — ${formatGroceryQty(i.qty, i.unit, i.name)}`)].join("\n")
      : "";
    const text = [...aisleText, stapleText].filter(Boolean).join("\n\n");
    const result = await shareOrCopy(text, `Week ${week + 1} grocery list`);
    if (result === "copied" || result === "shared") {
      toast(result === "copied" ? "Copied!" : "List shared.");
    } else {
      toast("Couldn't copy on this browser.");
    }
  }

  return (
    <>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="screen-title text-[clamp(1.5rem,7.2vw,1.75rem)] leading-[1.12] lg:text-[34px]">Week {week + 1} grocery list</h1>
          <p className="mt-1 text-sm font-medium text-muted">Days {from}–{to}</p>
          {!state.sharedDinners && !isDemo(state) && (
            <Link href="/household" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-action"><Users size={16} aria-hidden /> {size > 1 ? `Dinners for ${size} · Change` : "Cooking for more than you?"}</Link>
          )}
        </div>
        <div className="-mr-2 flex shrink-0">
          <button type="button" aria-label="Previous week" className={arrow} disabled={week === 0} onClick={() => setWeek(week - 1)}><ChevronLeft size={22} strokeWidth={1.75} aria-hidden /></button>
          <button type="button" aria-label="Next week" className={arrow} disabled={week === WEEK_COUNT - 1} onClick={() => setWeek(week + 1)}><ChevronRight size={22} strokeWidth={1.75} aria-hidden /></button>
        </div>
      </div>
      <SlidingPills
        items={Array.from({ length: WEEK_COUNT }, (_, i) => ({ id: String(i), label: `Week ${i + 1}` }))}
        value={String(week)}
        onChange={(id) => setWeek(Number(id))}
        layoutId="grocery-week-switch"
        ariaLabel="Grocery week"
        role="group"
        scroll
        className="w-full"
        itemClassName="min-w-11 flex-1 px-1 text-[13px] sm:text-sm"
      />
      {next !== null && week === next - 1 && (
        <Button variant="outline" size="md" className="w-full" onClick={() => setWeek(next)}>
          Shop for days {weekRange(next).from} to {weekRange(next).to}
        </Button>
      )}

      {items.length ? (
        <>
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <p className="text-sm font-semibold tabular-nums" role="status">{checked} of {items.length} items</p>
              <div className="flex items-center gap-1 sm:gap-3">
                <button
                  ref={filterRef}
                  type="button"
                  aria-pressed={hideChecked}
                  onClick={() => setHideChecked((value) => !value)}
                  className={`press min-h-11 rounded-full px-1 text-[13px] font-semibold min-[360px]:px-2 min-[360px]:text-sm sm:px-4 ${hideChecked ? "bg-pale text-link underline underline-offset-4" : "text-muted"}`}
                >
                  Hide checked
                </button>
                <Button
                  variant="outline"
                  size="md"
                  aria-label="Copy / Share list"
                  disabled={hideChecked && checked === items.length}
                  className="!px-2 !text-[15px] disabled:opacity-50 min-[360px]:!px-3 sm:!px-4"
                  onClick={() => void copyList()}
                >
                  <Share size={16} strokeWidth={1.75} aria-hidden /> Share
                </Button>
              </div>
            </div>
            <div
              role="progressbar"
              aria-label="Items checked"
              aria-valuemin={0}
              aria-valuemax={items.length}
              aria-valuenow={checked}
              aria-valuetext={`${checked} of ${items.length} items`}
              className="h-1.5 overflow-hidden rounded-full bg-line"
            >
              <motion.div
                className="h-full origin-left rounded-full bg-accent"
                initial={false}
                animate={{ scaleX: checked / items.length }}
                transition={reduce ? { duration: 0 } : gentle}
              />
            </div>
          </div>
          <div ref={listRef} className="space-y-4">
            <LayoutGroup key={week}>
              {hideChecked && checked === items.length ? (
                <ListEmpty
                  icon={Check}
                  title="Everything is checked"
                  body="Nice work. The full list is still here if you need it."
                >
                  <Button variant="outline" size="md" className="w-full" onClick={() => setHideChecked(false)}>Show checked items</Button>
                </ListEmpty>
              ) : checked === items.length ? (
                <ListEmpty
                  icon={Check}
                  title="Everything is checked"
                  body="Open Got it to review your list or uncheck an item."
                />
              ) : (
                <>
                  {visibleMains.length > 0 && (
                    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
                      {/* Keep the long Pantry & Frozen aisle in its own column instead of rebalancing on each tap. */}
                      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 empty:hidden">{aisles.slice(0, -1)}</div>
                      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 empty:hidden">{aisles.slice(-1)}</div>
                    </div>
                  )}
                  <PantryStaples items={visibleStaples} onToggle={onToggle} />
                </>
              )}
              {!hideChecked && checked > 0 && (
                <AisleGroup label="Got it" items={collected} onToggle={onToggle} collapsible />
              )}
            </LayoutGroup>
          </div>
          {others.map((list) => {
            const start = state.plan[0].date;
            const theirs = weekFor(list, addDays(start, from - 1), addDays(start, to - 1));
            return theirs && theirs.items.length > 0 && <SharedWeek key={list.who} list={list} week={theirs} />;
          })}
          {toCheck.map((recipe) => (
            <p key={recipe.id} className="text-sm text-muted">Check recipe: {recipe.title} doesn&apos;t say which {recipe.foods.join(" or ")} to buy.</p>
          ))}
          {checked > 0 && <Button variant="outline" onClick={finishShopping}>Done shopping</Button>}
          <SundayPrepTips tips={prepTips} />
          {checked > 0 && (
            <Button variant="neutral" size="md" className="w-full lg:max-w-md" onClick={() => {
              const previous = { groceryChecks: state.groceryChecks, stock: state.stock };
              app.clearGroceryWeek(week);
              toast("All items unchecked. That food is out of your kitchen too.", { actionLabel: "Undo", onAction: () => app.restoreGroceryChecks(previous) });
            }}>Uncheck all</Button>
          )}
        </>
      ) : (
        <ListEmpty
          icon={ShoppingCart}
          title="Your list builds itself"
          body="Meals from this week write the grocery list."
        >
          <Link href="/meals" className={`${buttonClass("outline", "md")} w-full`}>See this week’s meals</Link>
        </ListEmpty>
      )}
    </>
  );
}

function ListEmpty({ icon: Icon, title, body, children }: {
  icon: LucideIcon;
  title: string;
  body: string;
  children?: ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div initial={reduce ? false : { opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={softSpring}>
      <Card className="flex flex-col items-center !px-5 !py-8 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-pale text-action">
          <Icon size={24} strokeWidth={1.75} aria-hidden />
        </span>
        <h2 className="mt-3 text-xl font-medium">{title}</h2>
        <p className="mt-1.5 max-w-[30ch] text-[15px] leading-[1.45] text-muted">{body}</p>
        {children && <div className="mt-4 w-full max-w-[280px]">{children}</div>}
      </Card>
    </motion.div>
  );
}
