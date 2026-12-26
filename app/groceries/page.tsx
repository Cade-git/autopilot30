"use client";

import { ChevronLeft, ChevronRight, Copy } from "lucide-react";
import { useState } from "react";
import { AisleGroup } from "@/components/groceries/AisleGroup";
import { PantryStaples } from "@/components/groceries/PantryStaples";
import { AppScreen } from "@/components/layout/AppScreen";
import type { ReadyState } from "@/components/layout/AppScreen";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Sheet } from "@/components/ui/Sheet";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { useToast } from "@/components/ui/Toast";
import { targetsOn } from "@/lib/checkin";
import { AISLES, buildGroceryList, formatGroceryCost, groceryCost, groceryText, splitPantryStaples, WEEK_COUNT, weekIndexFor, weekRange } from "@/lib/groceries";
import { currentDayNumber } from "@/lib/plan";
import { useApp } from "@/lib/store";
import type { GroceryItem } from "@/lib/types";
import { copyText } from "@/lib/copyText";

export default function GroceriesPage() {
  return <AppScreen>{(state) => <Groceries state={state} />}</AppScreen>;
}

function Groceries({ state }: { state: ReadyState }) {
  const app = useApp();
  const toast = useToast();
  const [week, setWeek] = useState(() => weekIndexFor(currentDayNumber(state.profile.startDate, app.today)));
  const [confirming, setConfirming] = useState(false);

  const items = buildGroceryList(state.plan, week, state.groceryChecks, (date) => targetsOn(state, date).calorieTarget);
  const { mains, staples } = splitPantryStaples(items);
  const checked = items.filter((i) => i.checked).length;
  const { from, to } = weekRange(week);
  const arrow = "grid size-11 place-items-center text-muted disabled:opacity-25";

  const toggle = (item: GroceryItem) => app.setGrocery(week, item.keys, !item.checked);

  async function copyList() {
    const left = checked < items.length ? items.length - checked : items.length;
    toast((await copyText(groceryText(items))) ? `Copied ${left} ${left === 1 ? "item" : "items"}. Paste into Notes or Reminders.` : "Couldn't copy on this browser.");
  }

  return (
    <>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="screen-title">Week {week + 1} grocery list</h1>
          <p className="text-sm text-muted">Days {from}–{to}</p>
        </div>
        <div className="-mr-2 flex">
          <button type="button" aria-label="Previous week" className={arrow} disabled={week === 0} onClick={() => setWeek(week - 1)}><ChevronLeft size={22} aria-hidden /></button>
          <button type="button" aria-label="Next week" className={arrow} disabled={week === WEEK_COUNT - 1} onClick={() => setWeek(week + 1)}><ChevronRight size={22} aria-hidden /></button>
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
        itemClassName="min-w-0 flex-1 px-1 text-[12px] sm:flex-none sm:px-3.5 sm:text-sm"
      />

      {items.length ? (
        <>
          <Card>
            <p className="text-[22px] font-bold leading-tight tracking-tight tabular-nums">{formatGroceryCost(groceryCost(items, week))}</p>
            <p className="mt-1 text-sm text-muted">Estimated from typical US prices, for the amounts you use. Your store will differ.</p>
            <p className="mb-1.5 mt-3 text-sm font-medium tabular-nums">{checked} of {items.length} items</p>
            <ProgressBar value={checked} max={items.length} label="Items checked" className="h-1.5" />
            <div className="mt-4"><Button onClick={copyList}><Copy size={18} aria-hidden /> Copy Grocery List</Button></div>
          </Card>
          <div className="lg:columns-2 lg:gap-4">
          {AISLES.map(({ id, label }) => (
            <AisleGroup key={`${week}-${id}`} label={label} items={mains.filter((i) => i.aisle === id)} onToggle={toggle} />
          ))}
          </div>
          <PantryStaples items={staples} onToggle={toggle} />
          <div className="space-y-4 lg:max-w-md">
          <div>
            <p className="mb-2 text-sm font-medium text-muted">Reset / Regenerate Week</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="neutral" size="md" disabled={!checked} onClick={() => { app.clearGroceryWeek(week); toast("Checks reset."); }}>Reset checks</Button>
              <Button variant="neutral" size="md" onClick={() => setConfirming(true)}>Regenerate Week</Button>
            </div>
          </div>
          </div>
        </>
      ) : (
        <Card className="py-10 text-center text-muted">Your list builds itself from your meal plan.</Card>
      )}

      {confirming && (
        <Sheet title={`Regenerate week ${week + 1}?`} onClose={() => setConfirming(false)}>
          <p className="mb-4 text-muted">This rebuilds the list from your current meals and clears this week&apos;s checks.</p>
          <div className="space-y-2">
            <Button onClick={() => { app.clearGroceryWeek(week); setConfirming(false); toast("List rebuilt from your plan."); }}>Regenerate Week</Button>
            <Button variant="neutral" onClick={() => setConfirming(false)}>Keep my list</Button>
          </div>
        </Sheet>
      )}
    </>
  );
}
