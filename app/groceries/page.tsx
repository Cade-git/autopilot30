"use client";

import { Check, ChevronRight, Share, ShoppingCart, type LucideIcon } from "lucide-react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AisleGroup } from "@/components/groceries/AisleGroup";
import { FREEZE_TIP_MS, FreezeTip, freezeTipLeft, type FreezeTipState } from "@/components/groceries/FreezeTip";
import { readSessionListMemory, rememberScroll, rememberWeek, saveSessionListMemory, scrollToRestore, weekToOpen, type ListMemory } from "@/components/groceries/listMemory";
import { canUndoTick, doneShoppingPlace, doneShoppingText, listState, showsHideChecked, weekInProgress, type LastTick } from "@/components/groceries/listView";
import { PantryStaples } from "@/components/groceries/PantryStaples";
import { groceryShareText } from "@/components/groceries/qty";
import { SundayPrepTips } from "@/components/groceries/SundayPrepTips";
import { AppScreen } from "@/components/layout/AppScreen";
import type { ReadyState } from "@/components/layout/AppScreen";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { gentle, softSpring } from "@/components/ui/springs";
import { useToast } from "@/components/ui/Toast";
import { targetsOn } from "@/lib/checkin";
import { AISLES, buildGroceryList, isMoreKey, recipesToCheck, splitPantryStaples, WEEK_COUNT, weekRange } from "@/lib/groceries";
import { freezeTip, groceryItems } from "@/lib/kitchen";
import { currentDayNumber } from "@/lib/plan";
import { groceryWeekToOpen, nextShopWeek, weekFromParam } from "@/lib/planView";
import { shareOrCopy } from "@/lib/sharePlan";
import { sundayPrepTips } from "@/lib/sundayPrep";
import { useApp } from "@/lib/store";

/** How long a tick on a "more to buy" row can be taken back. Every other tick can be taken back until the next one. */
const UNDO_MS = 6000;

/** The page scroll belongs to whichever tab is in front. */
const onThisScreen = () => window.location.pathname.startsWith("/groceries");

export default function GroceriesPage() {
  return <AppScreen>{(state) => <Groceries state={state} />}</AppScreen>;
}

function Groceries({ state }: { state: ReadyState }) {
  const app = useApp();
  const toast = useToast();
  const currentDay = currentDayNumber(state.profile.startDate, app.today);
  const next = nextShopWeek(currentDay);
  // The Sunday reminder opens the week it talks about. Otherwise the list opens where it was left today.
  const [opened] = useState(() => ({
    asked: typeof window === "undefined" || !onThisScreen() ? null : weekFromParam(new URLSearchParams(window.location.search).get("week")),
    memory: readSessionListMemory(app.today),
  }));
  const memory = useRef<ListMemory | null>(opened.memory);
  const [week, setWeekState] = useState(() => {
    const left = next === null ? 0 : splitPantryStaples(groceryItems(state, next - 1, app.today)).mains.filter((item) => !item.checked).length;
    return weekToOpen(opened.asked, opened.memory, groceryWeekToOpen(currentDay, left));
  });
  const [hideChecked, setHideChecked] = useState(false);
  /** The last item ticked: a slip of the thumb is one tap to take back. */
  const [lastTick, setLastTick] = useState<LastTick | null>(null);
  /** A "more to buy" row has no tick of its own to take back, so the kitchen as it was is kept for a few seconds. */
  const [moreUndo, setMoreUndo] = useState<Pick<ReadyState, "groceryChecks" | "stock"> | null>(null);
  /** "Done shopping" was tapped for this week. It is said where the button was, until the list changes again. */
  const [done, setDone] = useState<{ week: number; count: number } | null>(null);
  const [gotItOpen, setGotItOpen] = useState(false);
  const [tip, setTip] = useState<FreezeTipState | null>(null);
  /** Until when a toast raised from this screen is in the lane above the tab bar. */
  const laneBusyUntil = useRef(0);
  const reduce = useReducedMotion();

  /** A toast from this screen. The freezer tip shares its lane, so it steps aside. */
  const notify: typeof toast = (message, action, options) => {
    setTip(null);
    laneBusyUntil.current = Date.now() + (options?.durationMs ?? (action ? 6000 : 4000));
    toast(message, action, options);
  };

  const setWeek = (to: number) => {
    setLastTick(null);
    setMoreUndo(null);
    setDone(null);
    setGotItOpen(false);
    setTip(null);
    setWeekState(to);
    // The week being left keeps its place; the one being opened starts where the page is now.
    memory.current = rememberScroll(rememberScroll(memory.current, app.today, week, window.scrollY), app.today, to, window.scrollY);
    saveSessionListMemory(memory.current);
  };

  useEffect(() => {
    // The link has done its job. Left in the address it would win over the remembered week on the next reload.
    if (opened.asked !== null) window.history.replaceState(window.history.state, "", window.location.pathname);
    const y = onThisScreen() ? scrollToRestore(opened.asked, opened.memory, week) : 0;
    // After the router has put a newly opened screen at the top.
    const frame = y > 0 ? window.requestAnimationFrame(() => window.scrollTo(0, y)) : 0;
    return () => window.cancelAnimationFrame(frame);
    // Once, when the list opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let timer = 0;
    const save = () => {
      window.clearTimeout(timer);
      if (!onThisScreen()) return;
      memory.current = rememberScroll(memory.current, app.today, week, window.scrollY);
      saveSessionListMemory(memory.current);
    };
    const onScroll = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(save, 160);
    };
    memory.current = rememberWeek(memory.current, app.today, week);
    saveSessionListMemory(memory.current);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", save);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", save);
    };
  }, [app.today, week]);

  useEffect(() => {
    if (!moreUndo) return;
    const timer = window.setTimeout(() => setMoreUndo(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [moreUndo]);

  useEffect(() => {
    if (!tip) return;
    // Coming back to this tab after the tip's time is up closes it at once.
    const timer = window.setTimeout(() => setTip(null), freezeTipLeft(tip, Date.now()));
    return () => window.clearTimeout(timer);
  }, [tip]);
  const listRef = useRef<HTMLDivElement>(null);
  const filterRef = useRef<HTMLButtonElement>(null);
  const doneRef = useRef<HTMLParagraphElement>(null);

  const items = buildGroceryList(state.plan, week, state.groceryChecks, (date) => targetsOn(state, date), { stock: state.stock ?? {}, today: app.today });
  const { mains, staples } = splitPantryStaples(items);
  const collected = items.filter((i) => i.checked);
  const checked = collected.length;
  const visibleMains = hideChecked ? mains.filter((i) => !i.checked) : mains;
  const visibleStaples = hideChecked ? staples.filter((i) => !i.checked) : staples;
  const { from, to } = weekRange(week);
  const prepTips = sundayPrepTips(state.plan, week);
  const toCheck = recipesToCheck(state.plan, week);
  const view = listState({ total: items.length, checked, hideChecked, week, currentDay });
  const doneAt = doneShoppingPlace(view, checked);
  const doneHere = done?.week === week ? done : null;
  const undoTick = canUndoTick(lastTick, week, items);
  const onward = weekInProgress(currentDay);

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
    const ticking = !!item && !item.checked;
    setLastTick(ticking && !isMoreKey(key) ? { week, key } : null);
    setMoreUndo(ticking && isMoreKey(key) ? { groceryChecks: state.groceryChecks, stock: state.stock } : null);
    setDone(null);
    app.toggleGrocery(week, key);
    const freeze = ticking ? freezeTip(state, item, app.today) : null;
    // A tip for the food just ticked replaces the one before it. A tick that needs no tip leaves it alone.
    if (freeze) setTip({ ...freeze, until: Date.now() + FREEZE_TIP_MS, lifted: Date.now() < laneBusyUntil.current });
  }

  function finishShopping() {
    setDone({ week, count: app.doneShopping(week) });
    // The button is gone: a keyboard or screen reader user lands on the sentence that replaced it.
    window.requestAnimationFrame(() => doneRef.current?.focus({ preventScroll: true }));
  }

  function reviewList() {
    setGotItOpen(true);
    window.requestAnimationFrame(() => {
      listRef.current?.querySelector('section[aria-label="Got it"]')?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
    });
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
    const text = groceryShareText([...groups, { label: "Pantry staples", items: visibleStaples }]);
    const result = await shareOrCopy(text, `Week ${week + 1} grocery list`);
    if (result === "copied" || result === "shared") {
      notify(result === "copied" ? "Copied!" : "List shared.");
    } else {
      notify("Couldn't copy on this browser.");
    }
  }

  const share = (
    <Button
      variant="outline"
      size="md"
      aria-label="Copy / Share list"
      disabled={hideChecked && checked === items.length}
      className="shrink-0 disabled:opacity-50 max-[359px]:!px-3.5"
      onClick={() => void copyList()}
    >
      <Share size={16} strokeWidth={1.75} aria-hidden /> <span className="max-[359px]:sr-only">Share</span>
    </Button>
  );
  const quiet = "min-h-11 rounded-full px-3 text-sm font-semibold transition-transform duration-press active:scale-[0.978]";

  const doneNote = doneHere && (
    <p
      ref={doneRef}
      tabIndex={-1}
      role="status"
      className="flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-inset px-4 text-center text-body-sm font-semibold text-ink"
    >
      <Check size={18} strokeWidth={2.75} className="shrink-0 text-action" aria-hidden />
      {doneShoppingText(doneHere.count)}
    </p>
  );

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="screen-title">Week {week + 1} grocery list</h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-caption font-medium text-muted">
            <span>Days {from}–{to}</span>
            {/* The next shop, one quiet tap away. It does what its week's pill does, so it takes no row of its own. */}
            {next !== null && week === next - 1 && (
              <button
                type="button"
                className="-my-[13px] inline-flex min-h-11 items-center gap-0.5 font-semibold text-link transition-transform duration-press active:scale-[0.978]"
                onClick={() => setWeek(next)}
              >
                Shop for days {weekRange(next).from} to {weekRange(next).to}
                <ChevronRight size={16} strokeWidth={1.75} aria-hidden />
              </button>
            )}
          </p>
        </div>
        {items.length > 0 && share}
      </div>
      <SlidingPills
        items={Array.from({ length: WEEK_COUNT }, (_, i) => ({
          id: String(i),
          // Five pills share 276px on the narrowest phones: the short form keeps air around each label.
          label: <><span className="min-[360px]:hidden" aria-hidden>Wk {i + 1}</span><span className="max-[359px]:sr-only">Week {i + 1}</span></>,
        }))}
        value={String(week)}
        onChange={(id) => setWeek(Number(id))}
        layoutId="grocery-week-switch"
        ariaLabel="Grocery week"
        role="group"
        scroll
        className="w-full"
        itemClassName="min-w-11 flex-1 px-1 text-caption sm:text-sm"
      />

      {items.length ? (
        <>
          <div className="!mt-2">
            {/* Pinned under the top bar (56px and its hairline), so the count stays in view down a long list. */}
            <div className="sticky top-[calc(57px+env(safe-area-inset-top))] z-10 -mx-4 bg-page px-4 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-3 after:bg-gradient-to-b after:from-page after:to-transparent lg:-mx-10 lg:px-10">
              <div className="flex min-h-11 items-center">
                <p className="mr-auto shrink-0 text-caption font-semibold tabular-nums" role="status">{checked} of {items.length} items</p>
                {showsHideChecked(view, checked, hideChecked) && (
                  <button
                    ref={filterRef}
                    type="button"
                    aria-pressed={hideChecked}
                    onClick={() => setHideChecked((value) => !value)}
                    className="group flex min-h-11 shrink-0 items-center px-1 text-sm font-semibold transition-transform duration-press active:scale-[0.978]"
                  >
                    <span className={`flex items-center gap-1 rounded-full px-2.5 py-1 ${hideChecked ? "bg-pale text-link" : "text-muted"}`}>
                      {hideChecked && <Check size={16} strokeWidth={2.75} aria-hidden />}
                      Hide checked
                    </span>
                  </button>
                )}
                {(undoTick || moreUndo) && (
                  <button
                    type="button"
                    className={`${quiet} -mr-3 shrink-0 text-link`}
                    onClick={() => {
                      if (moreUndo) app.restoreGroceryChecks(moreUndo);
                      else if (lastTick) app.toggleGrocery(week, lastTick.key);
                      setLastTick(null);
                      setMoreUndo(null);
                      setDone(null);
                      setTip(null);
                    }}
                  >
                    Undo
                  </button>
                )}
              </div>
              {/* The whole width of the bar is the progress: nothing beside the count has to make room for it. */}
              <div
                role="progressbar"
                aria-label="Items checked"
                aria-valuemin={0}
                aria-valuemax={items.length}
                aria-valuenow={checked}
                aria-valuetext={`${checked} of ${items.length} items`}
                className="absolute inset-x-4 bottom-0 h-1 overflow-hidden rounded-full bg-line lg:inset-x-10"
              >
                <motion.div
                  className="h-full origin-left rounded-full bg-accent"
                  initial={false}
                  animate={{ scaleX: checked / items.length }}
                  transition={reduce ? { duration: 0 } : gentle}
                />
              </div>
            </div>
            <div ref={listRef} className="mt-2 space-y-4">
              <LayoutGroup key={week}>
                {view === "all-hidden" ? (
                  <ListEmpty
                    icon={Check}
                    title="Everything is checked"
                    body="Nice work. The full list is still here if you need it."
                  >
                    <Button variant="outline" size="md" className="w-full" onClick={() => setHideChecked(false)}>Show checked items</Button>
                  </ListEmpty>
                ) : view === "all-checked" ? (
                  <ListEmpty
                    icon={Check}
                    title="Everything is checked"
                    body={doneHere ? null : "Nice work. The full list is still here if you need it."}
                  >
                    {doneHere ? doneNote : <Button onClick={finishShopping}>Done shopping</Button>}
                    <button type="button" className={`${quiet} mx-auto mt-1 flex items-center text-link`} onClick={reviewList}>Review list</button>
                  </ListEmpty>
                ) : (
                  <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
                    {/* Keep the long Pantry & Frozen aisle in its own column instead of rebalancing on each tap. */}
                    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 empty:hidden">{aisles.slice(0, -1)}</div>
                    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 empty:hidden">
                      {aisles.slice(-1)}
                      <PantryStaples items={visibleStaples} onToggle={onToggle} />
                    </div>
                  </div>
                )}
                {/* On a wide screen what is done sits beside what is left to do, each the width of an aisle. */}
                <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
                  {!hideChecked && checked > 0 && (
                    <AisleGroup label="Got it" items={collected} onToggle={onToggle} collapsible open={gotItOpen} onOpenChange={setGotItOpen} />
                  )}
                  <div className="min-w-0 space-y-4 empty:hidden">
                    {toCheck.map((recipe) => (
                      <p key={recipe.id} className="text-sm text-muted">Check recipe: {recipe.title} doesn&apos;t say which {recipe.foods.join(" or ")} to buy.</p>
                    ))}
                    <SundayPrepTips tips={prepTips} />
                    {checked > 0 && (
                      <div className="space-y-1">
                        {doneAt === "foot" && (doneHere ? doneNote : (
                          <Button variant={view === "all-hidden" ? "primary" : "outline"} onClick={finishShopping}>Done shopping</Button>
                        ))}
                        <div className="flex justify-end">
                          <button
                            type="button"
                            className={`${quiet} -mr-3 text-muted`}
                            onClick={() => {
                              const previous = { groceryChecks: state.groceryChecks, stock: state.stock };
                              setLastTick(null);
                              setMoreUndo(null);
                              setDone(null);
                              app.clearGroceryWeek(week);
                              notify("All items unchecked. That food is out of your kitchen too.", { actionLabel: "Undo", onAction: () => app.restoreGroceryChecks(previous) });
                            }}
                          >
                            Uncheck all
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </LayoutGroup>
            </div>
          </div>
        </>
      ) : view === "past" ? (
        <ListEmpty
          icon={Check}
          title="Nothing left to buy"
          body={`Days ${from} to ${to} are behind you.`}
        >
          {onward !== null && (
            <Button variant="outline" size="md" className="w-full" onClick={() => setWeek(onward)}>Open Week {onward + 1}</Button>
          )}
        </ListEmpty>
      ) : (
        <ListEmpty
          icon={ShoppingCart}
          title="Your list builds itself"
          body="Meals from this week write the grocery list."
        >
          <Link href="/meals?tab=plan" className={`${buttonClass("outline", "md")} w-full`}>See this week’s meals</Link>
        </ListEmpty>
      )}

      {/* The lane above the tab bar, where a toast would sit. */}
      <div className="toast-lane !mt-0">
        <AnimatePresence>
          {tip && (
            <FreezeTip
              key={`${tip.key}:${tip.until}`}
              tip={tip}
              onDismiss={() => setTip(null)}
              onFroze={() => {
                app.freezeFood(tip.key);
                setTip(null);
              }}
            />
          )}
        </AnimatePresence>
      </div>
    </>
  );
}

function ListEmpty({ icon: Icon, title, body, children }: {
  icon: LucideIcon;
  title: string;
  body: string | null;
  children?: ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div initial={reduce ? false : { opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={softSpring}>
      <Card className="flex flex-col items-center !px-5 !py-8 text-center">
        <span className="grid size-11 place-items-center rounded-full bg-pale text-action">
          <Icon size={22} strokeWidth={1.75} aria-hidden />
        </span>
        <h2 className="card-title mt-2.5">{title}</h2>
        {body && <p className="mt-1.5 max-w-[30ch] text-balance text-body-sm text-muted">{body}</p>}
        {children && <div className="mt-4 w-full max-w-xs">{children}</div>}
      </Card>
    </motion.div>
  );
}
