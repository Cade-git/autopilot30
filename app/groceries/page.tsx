"use client";

import { ChevronLeft, ChevronRight, Share2, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AisleGroup } from "@/components/groceries/AisleGroup";
import { PantryStaples } from "@/components/groceries/PantryStaples";
import { SundayPrepTips } from "@/components/groceries/SundayPrepTips";
import { AppScreen } from "@/components/layout/AppScreen";
import type { ReadyState } from "@/components/layout/AppScreen";
import { Button, buttonClass } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Sheet } from "@/components/ui/Sheet";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { useToast } from "@/components/ui/Toast";
import { targetsOn } from "@/lib/checkin";
import { AISLES, buildGroceryList, splitPantryStaples, WEEK_COUNT, weekIndexFor, weekRange } from "@/lib/groceries";
import { currentDayNumber } from "@/lib/plan";
import { shareOrCopy } from "@/lib/sharePlan";
import { sundayPrepTips } from "@/lib/sundayPrep";
import { useApp } from "@/lib/store";
import { formatGroceryQty } from "@/lib/units";

export default function GroceriesPage() {
  return <AppScreen>{(state) => <Groceries state={state} />}</AppScreen>;
}

function Groceries({ state }: { state: ReadyState }) {
  const app = useApp();
  const toast = useToast();
  const [week, setWeek] = useState(() => weekIndexFor(currentDayNumber(state.profile.startDate, app.today)));
  const [confirming, setConfirming] = useState(false);
  const [hideChecked, setHideChecked] = useState(false);
  const [copied, setCopied] = useState(false);

  const items = buildGroceryList(state.plan, week, state.groceryChecks, (date) => targetsOn(state, date).calorieTarget, (date) => targetsOn(state, date).proteinFloorG);
  const { mains, staples } = splitPantryStaples(items);
  const checked = items.filter((i) => i.checked).length;
  const visibleMains = hideChecked ? mains.filter((i) => !i.checked) : mains;
  const visibleStaples = hideChecked ? staples.filter((i) => !i.checked) : staples;
  const { from, to } = weekRange(week);
  const prepTips = sundayPrepTips(state.plan, week, state.profile.dietPreference, state.foodLikes, state.foodDislikes);
  const arrow = "grid size-11 place-items-center text-muted disabled:opacity-25";

  async function copyList() {
    const sourceMains = hideChecked ? visibleMains : mains;
    const sourceStaples = hideChecked ? visibleStaples : staples;
    const aisleText = AISLES.map(({ id, label }) => {
      const lines = sourceMains.filter((i) => i.aisle === id).map((i) => `- ${i.name} — ${formatGroceryQty(i.qty, i.unit, i.name)}`);
      return lines.length ? [label, ...lines].join("\n") : "";
    }).filter(Boolean);
    const stapleText = sourceStaples.length
      ? ["Pantry staples", ...sourceStaples.map((i) => `- ${i.name} — ${formatGroceryQty(i.qty, i.unit, i.name)}`)].join("\n")
      : "";
    const text = [...aisleText, stapleText].filter(Boolean).join("\n\n");
    const result = await shareOrCopy(text, `Week ${week + 1} grocery list`);
    if (result === "copied" || result === "shared") {
      setCopied(true);
      toast(result === "copied" ? "Copied!" : "List shared.");
      window.setTimeout(() => setCopied(false), 1600);
    } else {
      toast("Couldn't copy on this browser.");
    }
  }

  return (
    <>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="screen-title tabular-nums">Week {week + 1} grocery list</h1>
          <p className="text-sm tabular-nums text-muted">Days {from}–{to}</p>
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
          <div>
            <p className="mb-1.5 text-sm font-medium tabular-nums">{checked} of {items.length} items</p>
            <ProgressBar value={checked} max={items.length} label="Items checked" className="h-1.5" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="md" className="min-h-11" onClick={() => void copyList()}>
              <Share2 size={16} aria-hidden /> {copied ? "Copied!" : "Copy / Share list"}
            </Button>
            <button
              type="button"
              aria-pressed={hideChecked}
              onClick={() => setHideChecked((value) => !value)}
              className={`min-h-11 min-w-11 rounded-full px-4 text-sm font-semibold ${hideChecked ? "bg-pale text-link" : "btn-sheen border border-line text-ink"}`}
            >
              Hide checked
            </button>
          </div>
          <SundayPrepTips tips={prepTips} />
          {hideChecked && checked === items.length ? (
            <EmptyState
              icon={<ShoppingCart size={22} />}
              title="Everything is checked"
              body="Nice work. The full list is still here if you need it."
              action={<Button variant="outline" size="md" className="w-full" onClick={() => setHideChecked(false)}>Show checked items</Button>}
            />
          ) : (
            <>
          <div className="lg:columns-2 lg:gap-4">
          {AISLES.map(({ id, label }) => (
            <AisleGroup key={`${week}-${id}`} label={label} items={visibleMains.filter((i) => i.aisle === id)} onToggle={(key) => app.toggleGrocery(week, key)} />
          ))}
          </div>
          <PantryStaples items={visibleStaples} onToggle={(key) => app.toggleGrocery(week, key)} />
            </>
          )}
          <div className="space-y-4 lg:max-w-md">
          <div>
            <p className="mb-2 text-sm font-medium text-muted">Reset / Regenerate Week</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="neutral" size="md" disabled={!checked} onClick={() => {
                const previous = { ...state.groceryChecks };
                app.clearGroceryWeek(week);
                toast("All items unchecked.", { actionLabel: "Undo", onAction: () => app.restoreGroceryChecks(previous) });
              }}>Uncheck all</Button>
              <Button variant="neutral" size="md" onClick={() => setConfirming(true)}>Regenerate Week</Button>
            </div>
          </div>
          </div>
        </>
      ) : (
        <EmptyState
          icon={<ShoppingCart size={22} />}
          title="Your list builds itself"
          body="Meals from this week write the grocery list."
          action={<Link href="/meals" className={`${buttonClass("outline", "md")} w-full`}>See this week’s meals</Link>}
        />
      )}

      {confirming && (
        <Sheet title={`Regenerate week ${week + 1}?`} onClose={() => setConfirming(false)}>
          <p className="mb-4 text-muted">This rebuilds the list from your current meals and clears this week&apos;s checks.</p>
          <div className="space-y-2">
            <Button onClick={() => {
              const previous = { ...state.groceryChecks };
              app.clearGroceryWeek(week);
              setConfirming(false);
              toast("List rebuilt from your plan.", { actionLabel: "Undo", onAction: () => app.restoreGroceryChecks(previous) });
            }}>Regenerate Week</Button>
            <Button variant="neutral" onClick={() => setConfirming(false)}>Keep my list</Button>
          </div>
        </Sheet>
      )}
    </>
  );
}
