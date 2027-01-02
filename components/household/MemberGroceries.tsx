"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { formatShortDate } from "@/lib/dates";
import { COOK } from "@/lib/householdView";
import { useApp } from "@/lib/store";
import { SharedWeek, weekFor } from "./SharedLists";
import { useHouseholdWatch } from "./useHouseholdWatch";

/** Somebody who joined a household: the shared list first, the list for their own meals beside it. */
export function MemberGroceries({ own }: { own: ReactNode }) {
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
      {mine ? own : !cook || !week ? (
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
