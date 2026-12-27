"use client";

import { CalendarCheck, Check, Flame, RefreshCw, ShoppingCart, Store, TrendingDown, Utensils } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Dish } from "@/components/meals/Dish";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { useSlidingPill } from "@/components/ui/useSlidingPill";
import { FAST_FOOD, getFastFood } from "@/lib/data/fastFood";
import { findSwap, getMeal, SLOT_LABEL } from "@/lib/plan";
import { dayPortions, formatPortion } from "@/lib/portions";
import type { DietPreference, MealSlot } from "@/lib/types";
import { formatQty, kgToLb } from "@/lib/units";
import {
  AISLES,
  BASE_PLAN,
  clonePlan,
  DEMO_CALORIES,
  DEMO_DIET,
  DEMO_STEPS,
  groceriesFor,
  groceryChanges,
  markEaten,
  replaceMeal,
  setBailout,
  STALL_CHECK_IN,
  STALL_SERIES,
} from "./demo";
import { PhoneFrame } from "./PhoneFrame";
import { spring } from "./springs";

type Tab = "today" | "meals" | "list" | "trend";
type Overlay = "out" | null;

const TABS: { id: Tab; label: string; Icon: typeof CalendarCheck }[] = [
  { id: "today", label: "Today", Icon: CalendarCheck },
  { id: "meals", label: "Meals", Icon: Utensils },
  { id: "list", label: "Groceries", Icon: ShoppingCart },
  { id: "trend", label: "Progress", Icon: TrendingDown },
];

const R = 16;
const AROUND = 2 * Math.PI * R;

export function InteractivePhone({ diet = DEMO_DIET }: { diet?: DietPreference }) {
  const reduce = useReducedMotion();
  const [plan, setPlan] = useState(() => clonePlan(BASE_PLAN));
  const [tab, setTab] = useState<Tab>("today");
  const tabs = useSlidingPill<HTMLElement>("[aria-current='page']", tab);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [focus, setFocus] = useState<MealSlot>("lunch");
  const [seen, setSeen] = useState<string[]>([]);
  const [flash, setFlash] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [celebrate, setCelebrate] = useState(false);
  const [stepsDone, setStepsDone] = useState(false);
  const [weighed, setWeighed] = useState(true);
  const [approved, setApproved] = useState(false);
  const [chain, setChain] = useState<string>("All");
  const [innerScrollArmed, setInnerScrollArmed] = useState(false);
  const phoneRoot = useRef<HTMLDivElement>(null);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const root = phoneRoot.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) setInnerScrollArmed(false);
      },
      { threshold: 0.2 },
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  const day = plan[6];
  const portions = dayPortions(day, DEMO_CALORIES);
  const groceries = useMemo(() => groceriesFor(plan), [plan]);
  const focused = day.meals.find((m) => m.slot === focus) ?? day.meals.find((m) => !m.eaten) ?? day.meals[0];
  const eatenCount = day.meals.filter((m) => m.eaten).length;
  const mealsDone = eatenCount === day.meals.length;
  const chains = ["All", ...Array.from(new Set(FAST_FOOD.map((f) => f.chain)))];
  const orders = FAST_FOOD.filter((f) => chain === "All" || f.chain === chain);

  function ping(message: string) {
    setToast(message);
    window.setTimeout(() => setToast((current) => (current === message ? null : current)), 2200);
  }

  function syncGroceries(nextPlan: typeof plan) {
    const changes = groceryChanges(groceries, groceriesFor(nextPlan));
    setFlash(changes.map((c) => c.key));
    if (changes.length) ping("Grocery list updated");
    window.setTimeout(() => setFlash([]), 1600);
  }

  function toggleEaten(slot: MealSlot) {
    const meal = day.meals.find((m) => m.slot === slot)!;
    const next = markEaten(plan, 7, slot, !meal.eaten);
    setPlan(next);
    if (!meal.eaten) {
      setCelebrate(true);
      window.setTimeout(() => setCelebrate(false), 900);
      const remaining = next[6].meals.find((m) => !m.eaten);
      if (remaining) setFocus(remaining.slot);
      ping(remaining ? `${SLOT_LABEL[slot]} logged` : "Day 7 complete. EasyLean on.");
    }
  }

  function swapFocused() {
    const offered = new Set([...seen, focused.mealId]);
    const nextMeal = findSwap(day, focused.slot, { dietPreference: diet }, undefined, { offeredMealIds: offered });
    if (!nextMeal) {
      ping("No close swap for this meal");
      return;
    }
    const next = replaceMeal(plan, 7, focused.slot, nextMeal.id);
    setSeen(offered.has(nextMeal.id) ? [focused.mealId] : [...offered]);
    setPlan(next);
    syncGroceries(next);
  }

  function pickOrder(orderId: string) {
    const next = setBailout(plan, 7, focused.slot, orderId);
    setPlan(next);
    setOverlay(null);
    syncGroceries(next);
    ping("Drive-thru order saved");
  }

  const kcal = (approved ? STALL_CHECK_IN.proposed : STALL_CHECK_IN.current).calorieTarget;

  return (
    <PhoneFrame>
      <div
        ref={phoneRoot}
        className="relative flex min-h-0 flex-1 flex-col"
        onPointerDown={(event) => {
          pointerStart.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerUp={(event) => {
          const start = pointerStart.current;
          pointerStart.current = null;
          if (!start) return;
          if (Math.abs(event.clientX - start.x) < 10 && Math.abs(event.clientY - start.y) < 10) {
            setInnerScrollArmed(true);
          }
        }}
      >
        <div
          data-phone-main=""
          data-scroll-armed={innerScrollArmed ? "true" : undefined}
          className={`phone-scroll min-h-0 flex-1 overflow-x-clip px-3.5 pb-3 ${innerScrollArmed ? "overflow-y-auto" : "overflow-y-hidden"}`}
        >
          <AnimatePresence mode="wait" initial={false}>
            {tab === "today" && (
              <motion.div
                key="today"
                initial={reduce ? false : { opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduce ? undefined : { opacity: 0, x: -12 }}
                transition={spring}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[22px] font-bold tracking-[-0.04em]">Day 7 of 30</p>
                    <p className="text-xs text-muted">Today · follow the screen</p>
                  </div>
                  <p className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-streak-tint px-2.5 py-1 text-[11px] font-semibold text-streak-dark">
                    <Flame size={13} className="fill-streak text-streak" aria-hidden /> 6-day streak
                  </p>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
                  <div
                    className="h-full w-full origin-left rounded-full bg-brand"
                    style={{ transform: `translate3d(0,0,0) scaleX(${7 / 30})` }}
                  />
                </div>

                <ul className="mt-3 grid grid-cols-3 rounded-[22px] border border-line bg-white py-2 shadow-card">
                  {[
                    { id: "meals", label: "Meals", done: mealsDone, detail: `${eatenCount} of ${day.meals.length}`, share: eatenCount / day.meals.length },
                    { id: "steps", label: "Steps", done: stepsDone, detail: stepsDone ? "8,000" : "6,420", share: stepsDone ? 1 : 6420 / DEMO_STEPS },
                    { id: "weigh", label: "Weigh-in", done: weighed, detail: weighed ? "179.4 lb" : "Not yet", share: 0 },
                  ].map((row) => (
                    <li key={row.id} className="border-line [&+li]:border-l">
                      <button
                        type="button"
                        onClick={() => {
                          if (row.id === "steps") setStepsDone(true);
                          if (row.id === "weigh") setWeighed(true);
                        }}
                        className="flex min-h-11 w-full flex-col items-center gap-1 px-1 py-1.5 text-center"
                      >
                        <span className={`relative grid size-10 place-items-center rounded-full ${row.done ? "bg-action text-white" : ""}`}>
                          {row.done ? (
                            <Check size={18} strokeWidth={3} aria-hidden />
                          ) : (
                            <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" aria-hidden>
                              <circle cx="20" cy="20" r={R} fill="none" stroke="rgb(var(--inset))" strokeWidth="5" />
                              {row.share > 0 && (
                                <circle
                                  cx="20"
                                  cy="20"
                                  r={R}
                                  fill="none"
                                  stroke="rgb(var(--accent))"
                                  strokeWidth="5"
                                  strokeLinecap="round"
                                  strokeDasharray={`${Math.min(row.share, 0.97) * AROUND} ${AROUND}`}
                                />
                              )}
                            </svg>
                          )}
                        </span>
                        <span className="text-[11px] font-semibold leading-tight">{row.label}</span>
                        <span className="whitespace-nowrap text-[10px] tabular-nums text-muted">{row.detail}</span>
                      </button>
                    </li>
                  ))}
                </ul>

                <AnimatePresence>
                  {celebrate && (
                    <motion.p
                      initial={reduce ? false : { opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="mt-3 rounded-[18px] bg-brand-tint px-3 py-2 text-center text-sm font-semibold text-action"
                    >
                      Logged. Keep going.
                    </motion.p>
                  )}
                </AnimatePresence>

                <FocusedMeal
                  planned={focused}
                  portionLabel={formatPortion(portions[focused.slot].portion)}
                  onToggle={() => toggleEaten(focused.slot)}
                  onSwap={swapFocused}
                  onOut={() => setOverlay("out")}
                  onPlanned={() => {
                    const next = setBailout(plan, 7, focused.slot, undefined);
                    setPlan(next);
                    syncGroceries(next);
                  }}
                />

                <ul className="mt-2 divide-y divide-line px-0.5">
                  {day.meals
                    .filter((m) => m.slot !== focused.slot)
                    .map((planned) => {
                      const meal = getMeal(planned.mealId);
                      const order = planned.fastFoodOrderId ? getFastFood(planned.fastFoodOrderId) : undefined;
                      const name = order ? order.chain : meal.name;
                      return (
                        <li key={planned.slot} className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setFocus(planned.slot)}
                            className="flex min-h-[64px] min-w-0 flex-1 items-center gap-2.5 text-left"
                          >
                            {order ? (
                              <span className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-white text-muted">
                                <Store size={18} aria-hidden />
                              </span>
                            ) : (
                              <Dish meal={meal} className="size-11" priority />
                            )}
                            <span className={`min-w-0 ${planned.eaten ? "text-muted" : ""}`}>
                              <span className="block text-[11px] text-muted">{SLOT_LABEL[planned.slot]}</span>
                              <span className="block truncate text-[13px] font-semibold leading-snug">{name}</span>
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-pressed={planned.eaten}
                            aria-label={`${name} eaten`}
                            onClick={() => toggleEaten(planned.slot)}
                            className="grid size-11 shrink-0 place-items-center"
                          >
                            <span
                              className={`grid size-7 place-items-center rounded-full border-2 ${
                                planned.eaten ? "border-action bg-action text-white" : "border-disabled bg-white"
                              }`}
                            >
                              {planned.eaten && <Check size={14} strokeWidth={3} aria-hidden />}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                </ul>
              </motion.div>
            )}

            {tab === "meals" && (
              <motion.div
                key="meals"
                initial={reduce ? false : { opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduce ? undefined : { opacity: 0, x: -12 }}
                transition={spring}
              >
                <p className="text-[22px] font-bold tracking-[-0.04em]">Meals</p>
                <p className="text-xs text-muted">Day 7 · tap a meal to open it on Today</p>
                <ul className="mt-3 space-y-2">
                  {day.meals.map((planned) => {
                    const meal = getMeal(planned.mealId);
                    const order = planned.fastFoodOrderId ? getFastFood(planned.fastFoodOrderId) : undefined;
                    const name = order ? order.chain : meal.name;
                    return (
                      <li key={planned.slot}>
                        <button
                          type="button"
                          onClick={() => {
                            setFocus(planned.slot);
                            setTab("today");
                            setOverlay(null);
                          }}
                          className="flex min-h-11 w-full items-center gap-2.5 rounded-[18px] border border-line bg-white px-2.5 py-2 text-left shadow-card"
                        >
                          {order ? (
                            <span className="grid size-11 shrink-0 place-items-center rounded-full border border-line bg-canvas text-muted">
                              <Store size={18} aria-hidden />
                            </span>
                          ) : (
                            <Dish meal={meal} className="size-11" />
                          )}
                          <span className="min-w-0">
                            <span className="block text-[11px] text-muted">{SLOT_LABEL[planned.slot]}</span>
                            <span className={`block truncate text-[13px] font-semibold leading-snug ${planned.eaten ? "text-muted" : ""}`}>
                              {name}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </motion.div>
            )}

            {tab === "list" && (
              <motion.div
                key="list"
                initial={reduce ? false : { opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduce ? undefined : { opacity: 0, x: -12 }}
                transition={spring}
              >
                <p className="text-[22px] font-bold tracking-[-0.04em]">Groceries</p>
                <p className="text-xs text-muted">Days 1–7 · updates when you swap</p>
                <div className="mt-3 space-y-3">
                  {AISLES.map(({ id, label }) => {
                    const items = groceries.filter((item) => item.aisle === id);
                    if (!items.length) return null;
                    return (
                      <section key={id} className="rounded-[20px] border border-line bg-white p-3 shadow-card">
                        <h3 className="text-sm font-semibold">{label}</h3>
                        <ul className="mt-1 divide-y divide-line">
                          {items.map((item) => (
                            <li
                              key={item.key}
                              className={`flex min-h-11 items-center justify-between gap-2 rounded-xl px-1 text-[13px] ${
                                flash.includes(item.key) ? "grocery-flash bg-brand-tint" : ""
                              }`}
                            >
                              <span className="min-w-0 truncate">{item.name}</span>
                              <span className="shrink-0 tabular-nums text-muted">{formatQty(item.qty, item.unit)}</span>
                            </li>
                          ))}
                        </ul>
                      </section>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {tab === "trend" && (
              <motion.div
                key="trend"
                initial={reduce ? false : { opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduce ? undefined : { opacity: 0, x: -12 }}
                transition={spring}
              >
                <p className="text-[22px] font-bold tracking-[-0.04em]">Progress</p>
                <p className="text-xs text-muted">7-day average, not one noisy morning</p>
                <TrendChart />
                <div className="mt-3 rounded-[22px] bg-pine p-3.5 text-white">
                  <p className="text-[15px] font-bold leading-tight tracking-[-0.03em]">
                    {approved ? "Done. It starts tomorrow." : "Your weight has held steady. Want a small change?"}
                  </p>
                  <p className="mt-2 flex items-baseline gap-1.5">
                    <motion.span
                      key={kcal}
                      initial={reduce ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="text-[32px] font-bold leading-none tracking-[-0.04em] tabular-nums"
                    >
                      {kcal.toLocaleString("en-US")}
                    </motion.span>
                    <span className="text-xs text-white/70">calories a day</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => setApproved((v) => !v)}
                    className={`mt-3 flex min-h-11 w-full items-center justify-center rounded-full text-sm font-bold ${
                      approved ? "bg-white/15 text-white" : "bg-white text-ink"
                    }`}
                  >
                    {approved ? "Undo and look again" : "Yes, change it"}
                  </button>
                  <p className="mt-2 text-center text-[11px] text-white/70">
                    {approved ? "Meals and grocery list resized for you." : "Nothing changes unless you say yes."}
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <nav ref={tabs} aria-label="Preview screens" className="pill-track relative mx-2.5 mb-2.5 flex p-[5px]">
            <span className="sled nav-sled-pill" aria-hidden />
            {TABS.map(({ id, label, Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => {
                    setTab(id);
                    setOverlay(null);
                  }}
                  className={`relative z-10 flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-0.5 text-[10px] font-semibold leading-none tracking-[-0.03em] ${
                    active ? "text-link" : "text-[rgb(var(--tab-ink))]"
                  }`}
                >
                  <Icon size={17} strokeWidth={active ? 2.35 : 2} aria-hidden />
                  <span className="whitespace-nowrap text-center">{label}</span>
                </button>
              );
            })}
          </nav>

        <AnimatePresence>
          {overlay === "out" && (
            <motion.div
              className="absolute inset-0 z-30 flex flex-col justify-end bg-ink/40"
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <motion.div
                role="dialog"
                aria-label="Stuck out? Order one of these."
                initial={reduce ? false : { y: "100%" }}
                animate={{ y: 0 }}
                exit={reduce ? undefined : { y: "100%" }}
                transition={spring}
                className="max-h-[86%] overflow-hidden rounded-t-[28px] bg-white"
              >
                <div className="px-3.5 pb-3 pt-2">
                  <div className="mx-auto h-1 w-10 rounded-full bg-line" />
                  <div className="mt-2 flex items-center justify-between">
                    <h3 className="text-[15px] font-bold">Stuck out? Order one of these.</h3>
                    <button type="button" onClick={() => setOverlay(null)} className="grid size-11 place-items-center text-muted" aria-label="Close drive-thru list">
                      ✕
                    </button>
                  </div>
                  <div className="mt-1 pb-2">
                    <SlidingPills
                      items={chains.map((name) => ({ id: name, label: name }))}
                      value={chain}
                      onChange={setChain}
                      layoutId="phone-chain"
                      ariaLabel="Filter drive-thru chains"
                      role="group"
                      scroll
                      itemClassName="px-3 text-[12px]"
                    />
                  </div>
                  <div className="phone-scroll max-h-[280px] space-y-2 overflow-x-clip overflow-y-auto pb-2">
                    {orders.map((order) => (
                      <button
                        key={order.id}
                        type="button"
                        onClick={() => pickOrder(order.id)}
                        className="w-full rounded-[18px] border border-line bg-canvas p-3 text-left"
                      >
                        <p className="text-sm font-semibold text-action">{order.chain}</p>
                        <p className="mt-1 text-[13px] leading-snug">{order.order}</p>
                        <p className="mt-1 text-[11px] text-muted">
                          about {order.calories} kcal, {order.proteinG} g protein
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {toast && (
            <motion.p
              initial={reduce ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="absolute inset-x-6 bottom-[72px] z-40 rounded-full bg-ink px-3 py-2 text-center text-[12px] font-semibold text-white shadow-phone"
            >
              {toast}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </PhoneFrame>
  );
}

function FocusedMeal({
  planned,
  portionLabel,
  onToggle,
  onSwap,
  onOut,
  onPlanned,
}: {
  planned: (typeof BASE_PLAN)[0]["meals"][0];
  portionLabel: string;
  onToggle: () => void;
  onSwap: () => void;
  onOut: () => void;
  onPlanned: () => void;
}) {
  const reduce = useReducedMotion();
  const meal = getMeal(planned.mealId);
  const order = planned.fastFoodOrderId ? getFastFood(planned.fastFoodOrderId) : undefined;
  return (
    <div className="mt-3 rounded-[22px] border border-line bg-white p-3.5 shadow-card">
      <p className="text-[12px] font-semibold text-muted">
        <span className="text-ink">{SLOT_LABEL[planned.slot]}</span> · {order ? "eating out" : portionLabel}
      </p>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={order?.id ?? meal.id}
          initial={reduce ? false : { opacity: 0, rotate: -8, scale: 0.94 }}
          animate={{ opacity: 1, rotate: 0, scale: 1 }}
          exit={reduce ? undefined : { opacity: 0, rotate: 8, scale: 0.94 }}
          transition={spring}
          className="mt-2 flex items-center gap-3"
        >
          {order ? (
            <span className="grid size-[72px] shrink-0 place-items-center rounded-full border border-line bg-canvas text-muted">
              <Store size={26} aria-hidden />
            </span>
          ) : (
            <Dish meal={meal} className="size-[72px]" priority />
          )}
          <div className="min-w-0">
            <h3 className="text-[16px] font-bold leading-[1.15] tracking-[-0.03em]">{order ? order.chain : meal.name}</h3>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              {order ? order.order : `${meal.prepMinutes} min to make`}
              <br />
              {order ? `${order.calories} kcal · ${order.proteinG} g protein` : `${meal.calories} kcal · ${meal.proteinG} g protein`}
            </p>
          </div>
        </motion.div>
      </AnimatePresence>
      <div className="mt-3 grid grid-cols-2 gap-1.5">
        <motion.button
          type="button"
          whileTap={reduce ? undefined : { scale: 0.98 }}
          aria-pressed={planned.eaten}
          onClick={onToggle}
          className={`col-span-2 flex min-h-11 items-center justify-center gap-1.5 rounded-full text-sm font-bold ${
            planned.eaten ? "border border-action/40 bg-white text-action" : "bg-action text-white"
          }`}
        >
          <Check size={16} strokeWidth={2.75} aria-hidden /> {planned.eaten ? "Eaten" : "Mark Eaten"}
        </motion.button>
        {order ? (
          <button type="button" onClick={onPlanned} className="min-h-11 rounded-full border border-line bg-canvas text-[12px] font-semibold">
            My planned meal
          </button>
        ) : (
          <button type="button" onClick={onSwap} className="flex min-h-11 items-center justify-center gap-1 rounded-full border border-line bg-canvas text-[12px] font-semibold">
            <RefreshCw size={14} aria-hidden /> Swap Meal
          </button>
        )}
        <button type="button" onClick={onOut} className="flex min-h-11 items-center justify-center gap-1 rounded-full border border-line bg-canvas text-[12px] font-semibold">
          <Store size={14} aria-hidden /> {order ? "Change order" : "Eating out?"}
        </button>
      </div>
    </div>
  );
}

function TrendChart() {
  const reduce = useReducedMotion();
  const stall = STALL_SERIES.filter((p) => p.avgKg !== null).slice(-7);
  const points = stall;
  const values = points.map((p) => kgToLb(p.avgKg ?? p.weightKg!));
  const min = Math.min(...values) - 0.4;
  const max = Math.max(...values) + 0.4;
  const x = (i: number) => 12 + (i / Math.max(1, points.length - 1)) * 236;
  const y = (lb: number) => 18 + ((max - lb) / (max - min)) * 78;
  const d = values.map((lb, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)} ${y(lb).toFixed(1)}`).join(" ");

  return (
    <figure className="mt-3 rounded-[22px] border border-line bg-white p-3 shadow-card">
      <figcaption className="mb-1 flex items-center justify-between text-[11px] text-muted">
        <span>7-day average</span>
        <span className="font-semibold text-ink">{values.at(-1)?.toFixed(1)} lb</span>
      </figcaption>
      <svg viewBox="0 0 260 110" className="h-[110px] w-full" role="img" aria-label="Sample 7-day rolling weight trend">
        {points.map((p, i) =>
          p.weightKg === null ? null : (
            <circle key={p.date} cx={x(i)} cy={y(kgToLb(p.weightKg))} r={3} fill="rgb(var(--detail))" />
          ),
        )}
        <motion.path
          d={d}
          fill="none"
          stroke="rgb(var(--accent))"
          strokeWidth={2.6}
          strokeLinecap="round"
          initial={reduce ? false : { pathLength: 0 }}
          whileInView={{ pathLength: 1 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: reduce ? 0 : 1.1, ease: "easeOut" }}
        />
      </svg>
    </figure>
  );
}
