"use client";

import { Check, ChevronRight, Share, ShoppingCart, Users, type LucideIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { LayoutGroup, motion, useReducedMotion } from "@/components/ui/motion";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AisleGroup } from "@/components/groceries/AisleGroup";
import { FREEZE_TIP_MS, FROZEN_MS, FreezeTip, freezeTipLeft, type FreezeTipState } from "@/components/groceries/FreezeTip";
import { readSessionListMemory, rememberHide, rememberScroll, rememberWeek, saveSessionListMemory, scrollToRestore, weekToOpen, type ListMemory } from "@/components/groceries/listMemory";
import type { RowNote } from "@/components/groceries/GroceryRow";
import { canUndoTick, doneShoppingPlace, doneShoppingText, listState, noteAfter, showsHideChecked, weekInProgress, type LastTick } from "@/components/groceries/listView";
import { PantryStaples } from "@/components/groceries/PantryStaples";
import { weekShareText } from "@/components/groceries/qty";
import { SundayPrepTips } from "@/components/groceries/SundayPrepTips";
import { useTwoColumns } from "@/components/groceries/useTwoColumns";
import { SharedWeek, weekFor } from "@/components/household/SharedLists";
import { useHouseholdWatch } from "@/components/household/useHouseholdWatch";
import { AppScreen } from "@/components/layout/AppScreen";
import type { ReadyState } from "@/components/layout/AppScreen";
import { Button, buttonClass } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { softSpring } from "@/components/ui/springs";
import { useToast } from "@/components/ui/Toast";
import { addDays } from "@/lib/dates";
import { isDemo } from "@/lib/demo";
import { AISLES, isMoreKey, recipesToCheck, splitPantryStaples, WEEK_COUNT, weekRange } from "@/lib/groceries";
import { householdSize } from "@/lib/household";
import { freezeTip, groceryItems } from "@/lib/kitchen";
import { currentDayNumber, isPlanFinished } from "@/lib/plan";
import { groceryWeekToOpen, nextShopWeek, weekFromParam } from "@/lib/planView";
import { shareOrCopy } from "@/lib/sharePlan";
import { sundayPrepTips } from "@/lib/sundayPrep";
import { useApp } from "@/lib/store";
import { useAwake } from "@/lib/ui/useAwake";

/** Only for somebody who joined a household. */
const MemberGroceries = dynamic(() => import("@/components/household/MemberGroceries").then((mod) => mod.MemberGroceries), { ssr: false });

/** How long a tick on a "more to buy" row can be taken back. Every other tick can be taken back until the next one. */
const UNDO_MS = 6000;

/** The page scroll belongs to whichever tab is in front. */
const onThisScreen = () => window.location.pathname.startsWith("/groceries");

export default function GroceriesPage() {
  return <AppScreen>{(state) => (state.sharedDinners ? <MemberGroceries own={<Groceries state={state} />} /> : <Groceries state={state} />)}</AppScreen>;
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
  const [hideChecked, setHideCheckedState] = useState(!!opened.memory?.hide);
  /** Something was ticked on this visit: they are in the store. */
  const [shopping, setShopping] = useState(false);
  useAwake(shopping);
  /** The last item ticked: a slip of the thumb is one tap to take back. */
  const [lastTick, setLastTick] = useState<LastTick | null>(null);
  /** A "more to buy" row has no tick of its own to take back, so the kitchen as it was is kept for a few seconds. */
  const [moreUndo, setMoreUndo] = useState<Pick<ReadyState, "groceryChecks" | "stock"> | null>(null);
  /** "Done shopping" was tapped for this week. It is said where the button was, until the list changes again. */
  const [done, setDone] = useState<{ week: number; count: number } | null>(null);
  const [gotItOpen, setGotItOpen] = useState(false);
  const [tip, setTip] = useState<FreezeTipState | null>(null);
  const reduce = useReducedMotion();
  const wide = useTwoColumns();

  const setHideChecked = (on: boolean) => {
    setHideCheckedState(on);
    memory.current = rememberHide(memory.current, app.today, week, on);
    saveSessionListMemory(memory.current);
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

  // This screen is kept while another tab is in front. What it said about the last tap is old news by the time it is
  // shown again, so it goes when the screen is put away.
  useEffect(() => () => {
    setLastTick(null);
    setMoreUndo(null);
    setDone(null);
    setTip(null);
    setShopping(false);
  }, []);

  useEffect(() => {
    if (!moreUndo) return;
    const timer = window.setTimeout(() => setMoreUndo(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [moreUndo]);

  useEffect(() => {
    if (!tip) return;
    let timer = 0;
    let lastTouch = 0;
    const touched = () => { lastTouch = Date.now(); };
    // Counted from when it was raised. Closing moves the rows below, so it waits while somebody is using the list.
    const wait = () => {
      timer = window.setTimeout(() => {
        if (freezeTipLeft(tip, lastTouch, Date.now()) > 0) wait();
        else setTip(null);
      }, freezeTipLeft(tip, lastTouch, Date.now()));
    };
    wait();
    const events = ["pointerdown", "pointerup", "touchmove", "scroll"] as const;
    for (const event of events) window.addEventListener(event, touched, { passive: true, capture: true });
    return () => {
      window.clearTimeout(timer);
      for (const event of events) window.removeEventListener(event, touched, { capture: true });
    };
  }, [tip]);
  const listRef = useRef<HTMLDivElement>(null);
  const filterRef = useRef<HTMLButtonElement>(null);
  const doneRef = useRef<HTMLParagraphElement>(null);

  useHouseholdWatch();
  const size = householdSize(state);
  const others = !state.sharedDinners && app.household && app.household !== "not_ready" ? app.household.lists : [];

  const items = groceryItems(state, week, app.today);
  const { mains, staples } = splitPantryStaples(items);
  const collected = items.filter((i) => i.checked);
  const checked = collected.length;
  const visibleMains = hideChecked ? mains.filter((i) => !i.checked) : mains;
  const visibleStaples = hideChecked ? staples.filter((i) => !i.checked) : staples;
  const { from, to } = weekRange(week);
  const prepTips = sundayPrepTips(state.plan, week);
  const toCheck = recipesToCheck(state.plan, week);
  // The day number stops at 30. Once the plan is over, every week is behind them.
  const listDay = isPlanFinished(state.profile.startDate, app.today) ? WEEK_COUNT * 7 + 1 : currentDay;
  const view = listState({ total: items.length, checked, hideChecked, week, currentDay: listDay });
  const doneAt = doneShoppingPlace(view, checked);
  const doneHere = done?.week === week ? done : null;
  const undoTick = canUndoTick(lastTick, week, items);
  const onward = weekInProgress(listDay);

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
    if (ticking) setShopping(true);
    app.toggleGrocery(week, key);
    const freeze = ticking ? freezeTip(state, item, app.today) : null;
    // A tip for the food just ticked replaces the one before it. A tick that needs no tip leaves it alone.
    if (item && freeze) {
      const raised = Date.now();
      setTip({ ...freeze, name: item.name, raised, until: raised + FREEZE_TIP_MS, row: key });
    }
    // Back on the list, the food has not been bought: there is nothing to freeze.
    else if (!ticking && tip?.row === key) setTip(null);
  }

  function finishShopping() {
    setShopping(false);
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

  const tipLine = tip && (
    <FreezeTip
      key={`tip:${tip.row}:${tip.raised}`}
      tip={tip}
      onDismiss={() => setTip(null)}
      onFroze={() => {
        app.freezeFood(tip.key);
        setTip({ ...tip, frozen: true, until: Date.now() + FROZEN_MS });
      }}
    />
  );
  /** The tip's place in a group of rows: where the ticked row had been. Null when that row is not in the group. */
  const tipIn = (rows: typeof items): RowNote | null => {
    const after = tip && tipLine ? noteAfter(tip.row, rows) : undefined;
    return tipLine && after !== undefined ? { after, node: tipLine } : null;
  };
  const groups = AISLES.map(({ id, label }) => ({
    id,
    label,
    items: visibleMains.filter((item) => item.aisle === id),
    note: tipIn(mains.filter((item) => item.aisle === id)),
  }));
  // An aisle with nothing left to show is not drawn. A tip for its last row still is, where the aisle was.
  const aisles = groups.map((group) => group.items.length > 0 ? (
    <AisleGroup key={group.id} label={group.label} items={group.items.filter((item) => !item.checked)} onToggle={onToggle} note={group.note} />
  ) : group.note && <ul key={group.id}>{group.note.node}</ul>);
  const staplesNote = tipIn(staples);

  async function copyList() {
    const text = weekShareText(week, [
      ...AISLES.map(({ id, label }) => ({ label, items: mains.filter((item) => item.aisle === id) })),
      { label: "Pantry staples", items: staples },
    ]);
    const result = await shareOrCopy(text, `Week ${week + 1} grocery list`);
    if (result === "cancelled") return; // They closed the share sheet themselves.
    toast(result === "copied" ? "Copied!" : result === "shared" ? "List shared." : "Couldn't copy on this browser.");
  }

  const share = (
    <Button
      variant="outline"
      size="md"
      aria-label="Copy / Share list"
      className="shrink-0 max-[359px]:!px-3.5"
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
      className="flex min-h-[52px] items-center justify-center rounded-control text-center text-body-sm font-semibold text-ink"
    >
      {/* Words with a check, not a pill: a grey pill the size of the button read as the button switched off. */}
      <span className="text-balance">
        <Check size={18} strokeWidth={2.75} className="-mt-0.5 mr-1.5 inline text-action" aria-hidden />
        {doneShoppingText(doneHere.count)}
      </span>
    </p>
  );
  const gotIt = !hideChecked && checked > 0 && (
    <AisleGroup label="Got it" items={collected} onToggle={onToggle} collapsible open={gotItOpen} onOpenChange={setGotItOpen} />
  );
  const foot = (
    <div className="min-w-0 space-y-4 empty:hidden">
      {others.map((list) => {
        const start = state.plan[0].date;
        const theirs = weekFor(list, addDays(start, from - 1), addDays(start, to - 1));
        return theirs && theirs.items.length > 0 && <SharedWeek key={list.who} list={list} week={theirs} />;
      })}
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
                setTip(null);
                app.clearGroceryWeek(week);
                toast("All items unchecked. That food is out of your kitchen too.", { actionLabel: "Undo", onAction: () => app.restoreGroceryChecks(previous) });
              }}
            >
              Uncheck all
            </button>
          </div>
        </div>
      )}
    </div>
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
          {!state.sharedDinners && !isDemo(state) && (
            <Link href="/household" className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-action"><Users size={16} aria-hidden /> {size > 1 ? `Dinners for ${size} · Change` : "Cooking for more than you?"}</Link>
          )}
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
        className="w-full max-[359px]:!mt-2 max-[359px]:!p-0.5"
        itemClassName="min-w-11 flex-1 px-1 text-caption sm:text-sm"
      />

      {items.length ? (
        <>
          {/* On the narrowest phones the count sits closer under the week pills, so one more row is in view. */}
          <div className="!mt-2 max-[359px]:!mt-0">
            {/* Pinned under the top bar (56px and its hairline), so the count stays in view down a long list. */}
            <div className="sticky top-[calc(57px+env(safe-area-inset-top))] z-10 -mx-4 bg-page px-4 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-3 after:bg-gradient-to-b after:from-page after:to-transparent md:-mx-8 md:px-8 lg:-mx-10 lg:px-10">
              <div className="flex min-h-11 items-center">
                <p className="mr-auto shrink-0 text-caption font-semibold tabular-nums" role="status">{checked} of {items.length} items</p>
                {/* Undo comes and goes on the left of Hide checked, so Hide checked never moves under a thumb. */}
                {(undoTick || moreUndo) && (
                  <button
                    type="button"
                    className={`${quiet} shrink-0 text-link ${showsHideChecked(view, checked, hideChecked) ? "" : "-mr-3"}`}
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
                {showsHideChecked(view, checked, hideChecked) && (
                  <button
                    ref={filterRef}
                    type="button"
                    aria-pressed={hideChecked}
                    onClick={() => setHideChecked(!hideChecked)}
                    className={`flex min-h-11 shrink-0 items-center px-1 text-sm font-semibold transition-transform duration-press active:scale-[0.978] ${hideChecked ? "-mr-1" : "-mr-3.5"}`}
                  >
                    <span className={`flex items-center gap-1 rounded-full px-2.5 py-1 ${hideChecked ? "bg-pale text-link" : "text-muted"}`}>
                      {hideChecked && <Check size={16} strokeWidth={2.75} aria-hidden />}
                      Hide checked
                    </span>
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
                className="absolute inset-x-4 bottom-0 h-1 overflow-hidden rounded-full bg-line md:inset-x-8 lg:inset-x-10"
              >
                <div className="h-full origin-left rounded-full bg-accent transition-transform duration-300 ease-out" style={{ transform: `scaleX(${checked / items.length})` }} />
              </div>
            </div>
            <div ref={listRef} className="mt-4 space-y-4">
              <LayoutGroup key={week}>
                {view === "list" ? (
                  <>
                    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:grid-cols-2">
                      {/*
                        Keep the long Pantry & Frozen aisle in its own column instead of rebalancing on each tap. From
                        tablet width what is done and what comes after follow the left column, so it has no hole.
                      */}
                      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 [&:not(:has(>:not(:empty)))]:hidden">
                        {aisles.slice(0, -1)}
                        {wide && gotIt}
                        {wide && foot}
                      </div>
                      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 empty:hidden">
                        {aisles.slice(-1)}
                        {visibleStaples.length > 0 ? (
                          <PantryStaples items={visibleStaples} onToggle={onToggle} note={staplesNote} />
                        ) : staplesNote && <ul>{staplesNote.node}</ul>}
                      </div>
                    </div>
                    {!wide && gotIt}
                    {!wide && foot}
                  </>
                ) : (
                  // Nothing left to buy: one column, the width of a card, also on a wide screen.
                  <div className="mx-auto w-full space-y-4 md:max-w-xl">
                    {view === "all-hidden" ? (
                      <ListEmpty
                        icon={Check}
                        title="Everything is checked"
                        body="Nice work. The full list is still here if you need it."
                      >
                        <Button variant="outline" size="md" className="w-full" onClick={() => setHideChecked(false)}>Show checked items</Button>
                      </ListEmpty>
                    ) : (
                      <ListEmpty
                        icon={Check}
                        title="Everything is checked"
                        body={doneHere ? null : "Nice work. The full list is still here if you need it."}
                      >
                        {doneHere ? doneNote : <Button onClick={finishShopping}>Done shopping</Button>}
                        {/* The link's own height is its room: pulled in, so the card ends as far under the words as it starts above the icon. */}
                        <button type="button" className={`${quiet} mx-auto -mb-3 mt-1 flex items-center text-link`} onClick={reviewList}>Review list</button>
                      </ListEmpty>
                    )}
                    {tipLine && <ul>{tipLine}</ul>}
                    {gotIt}
                    {foot}
                  </div>
                )}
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
    <motion.div className="mx-auto w-full md:max-w-xl" initial={reduce ? false : { opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={softSpring}>
      {/* On the shortest phones the round mark steps aside, so the card's button opens above the tab bar. */}
      <Card className="flex flex-col items-center !px-5 !py-8 text-center [@media(max-height:600px)]:!py-5">
        <span className="grid size-11 place-items-center rounded-full bg-pale text-action [@media(max-height:600px)]:hidden">
          <Icon size={22} strokeWidth={1.75} aria-hidden />
        </span>
        <h2 className="card-title mt-2.5 [@media(max-height:600px)]:mt-0">{title}</h2>
        {body && <p className="mt-1.5 max-w-[30ch] text-balance text-body-sm text-muted">{body}</p>}
        {children && <div className="mt-4 w-full max-w-xs">{children}</div>}
      </Card>
    </motion.div>
  );
}
