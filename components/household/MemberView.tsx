"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Dish } from "@/components/meals/Dish";
import { AllergenNote } from "@/components/legal/AllergenNote";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Collapse } from "@/components/ui/Collapse";
import { SwitchRow } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { formatShortDate, weekdayOf } from "@/lib/dates";
import { whyNot } from "@/lib/householdApi";
import { COOK, type HouseholdView, type SharedDinnerView } from "@/lib/householdView";
import { timeToMake } from "@/lib/mealTime";
import { getMeal } from "@/lib/plan";
import { formatPortion } from "@/lib/portions";
import { useApp } from "@/lib/store";
import { SimpleRecipe } from "./Plates";
import { SharedWeek } from "./SharedLists";

const FIRST = 4;

export function MemberView({ view, hasPlan }: { view: HouseholdView; hasPlan: boolean }) {
  const app = useApp();
  const toast = useToast();
  const [all, setAll] = useState(false);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const change = async (action: string, more: object, said?: string) => {
    setBusy(true);
    const { ok, data } = await app.changeHousehold(action, more);
    setBusy(false);
    if (!ok) toast(whyNot(data));
    else if (said) toast(said);
  };
  const list = view.lists.find((l) => l.who === COOK);
  const week = list?.weeks[0];

  return (
    <>
      <header>
        <h1 className="screen-title">Dinner with {view.cookName}</h1>
        <p className="mt-1 text-body-sm text-muted">{view.cookName} plans these dinners. {hasPlan ? "They're on your Today too, sized for you." : "Your portion is next to your name."}</p>
      </header>
      {!view.dinners.length && <Card><p className="text-muted">{view.cookName} has no dinners planned yet. They show up here as soon as there are some.</p></Card>}
      {view.dinners.slice(0, all ? undefined : FIRST).map((dinner) => <Dinner key={dinner.date} dinner={dinner} me={view.me} today={app.today} />)}
      {view.dinners.length > FIRST && <Button variant="neutral" size="md" className="w-full" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show ${view.dinners.length - FIRST} more dinners`}</Button>}
      {!hasPlan && (
        <Card className="space-y-3">
          <h2 className="text-base font-semibold">Want breakfast and lunch planned too?</h2>
          <p className="text-sm text-muted">Make your own plan. These dinners stay in it, sized for you.</p>
          <Link href="/onboarding" className={buttonClass("outline", "md")}>Make my own plan</Link>
        </Card>
      )}
      {hasPlan ? (
        <Link href="/groceries" className={buttonClass("outline", "md") + " w-full"}>Open the shared grocery list</Link>
      ) : list && week && (
        <section aria-label="Shared grocery list" className="space-y-3">
          <h2 className="card-title pt-2">Shared grocery list</h2>
          <p className="text-sm text-muted">{formatShortDate(week.from)} to {formatShortDate(week.to)}. {view.cookName} sees what you check off.</p>
          <SharedWeek list={list} week={week} byAisle />
        </section>
      )}
      <AllergenNote />
      <Card className="!py-2">
        {hasPlan && (<>
          <SwitchRow label="Show groceries for my own meals" checked={view.shareOwn} onChange={(on) => void change("share_own", { on })} />
          <p className="pb-2 text-sm text-muted">So whoever is at the store can get yours too.</p>
        </>)}
        <div className={`flex flex-wrap items-center justify-between gap-2 ${hasPlan ? "border-t border-line" : ""}`}>
          <p className="min-w-0 flex-1 py-2 text-sm text-muted">{sure ? "Leave? You go back to your own dinners, and nobody here sees yours." : `You're in ${view.cookName}'s household.`}</p>
          <span className="flex shrink-0">
            {sure && <button type="button" className="min-h-11 px-2 text-sm font-semibold text-muted" onClick={() => setSure(false)}>Stay</button>}
            <button type="button" disabled={busy} className={`min-h-11 px-2 text-sm font-semibold ${sure ? "text-streak-dark" : "text-muted"}`} onClick={() => (sure ? void change("leave", {}, "You left the household.") : setSure(true))}>Leave</button>
          </span>
        </div>
      </Card>
    </>
  );
}

function Dinner({ dinner, me, today }: { dinner: SharedDinnerView; me: string; today: string }) {
  const [open, setOpen] = useState(false);
  const meal = dinner.recipe ?? getMeal(dinner.mealId);
  const total = dinner.plates.filter((p) => !p.meal).reduce((sum, p) => sum + p.portion, 0);
  const plates = [...dinner.plates].sort((a, b) => Number(b.who === me) - Number(a.who === me));
  return (
    <Card className="!p-4">
      <div className="flex items-center gap-3">
        <Dish meal={meal} className="size-16" />
        <div className="min-w-0">
          <p className="text-sm text-muted">{dinner.date === today ? "Tonight" : `${weekdayOf(dinner.date)}, ${formatShortDate(dinner.date)}`} · {timeToMake(meal)}</p>
          <h2 className="font-semibold leading-snug">{meal.name}</h2>
        </div>
      </div>
      <ul className="mt-2 divide-y divide-line text-body-sm">
        {plates.map((p) => (
          <li key={p.who} className="flex justify-between gap-3 py-1.5">
            <span className={`min-w-0 truncate ${p.who === me ? "font-semibold" : ""}`}>{p.who === me ? "Your plate" : p.meal ? p.name : `${p.name}'s plate`}</span>
            <span className="max-w-[60%] text-right tabular-nums text-muted">{p.meal ? p.meal.name : formatPortion(p.portion)}</span>
          </li>
        ))}
      </ul>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 items-center gap-1 text-sm font-semibold text-action">
        {open ? "Hide recipe" : `How to make it for ${dinner.plates.filter((p) => !p.meal).length}`}
        <ChevronDown size={16} className={`transition-transform duration-fast ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      <Collapse open={open}><SimpleRecipe meal={meal} portion={total} /></Collapse>
    </Card>
  );
}
