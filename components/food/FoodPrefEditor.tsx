"use client";

import { ChevronDown, Heart, Plus, Search } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { createFoodPrefAutosave, type FoodPrefSnapshot } from "@/lib/logic/foodPrefAutosave";
import {
  extraSavedFoods,
  foodPickerFoods,
  foodPickerQueryMatch,
  openingFoods,
  listHasPickerFood,
  savedMatchesPickerFood,
  type FoodPickerFood,
} from "@/lib/logic/foodPicker";
import {
  applyFoodPrefAdd,
  foodPrefLabel,
  normalizeFoodTerm,
  sameFoodTerm,
} from "@/lib/logic/foodPrefs";
import { prepareFoodChipTap } from "./foodPrefChipTap";
import "./food-pref.css";

interface Props {
  dislikes: string[];
  likes: string[];
  onChange: (next: { dislikes: string[]; likes: string[] }) => void;
  /** Onboarding wraps the editor in the collapsible card. */
  collapsible?: boolean;
  /** Start the onboarding accordion expanded so the last step is filled in on first paint. */
  defaultOpen?: boolean;
  /**
   * No "Added" notice with Undo. The quiz sets it: its main button rides the bottom of the screen where the notice
   * would land, the chip already shows it is chosen, and tapping it again takes it back.
   */
  quiet?: boolean;
  /** Settings persists after each change. Quiz leaves this off and keeps draft state only. */
  autoSave?: boolean;
  /** Immediate device write on every tap. Server sync stays on the debounced onAutoSave path. */
  onLocalWrite?: (next: FoodPrefSnapshot) => void;
  onAutoSave?: (next: FoodPrefSnapshot) => void | Promise<void>;
  onFlushSync?: () => void | Promise<void>;
  /** Run a pending plan regen now when leaving the editor in-app. */
  onFlushPlan?: () => void | Promise<void>;
  /** Pause a pending pref regen on hide without sending /api/plan. */
  onPausePlan?: () => void;
  /** Resume a cancelled pref regen after reload or becoming visible. */
  onResumePlan?: () => void;
}

const CHIP_SPRING = { type: "spring" as const, stiffness: 500, damping: 30 };
const TOAST_MS = 3000;
const BATCH_MS = 1500;

function ChipIcon({
  tone,
  reduce,
}: {
  tone: "likes" | "dislikes";
  reduce: boolean | null;
}) {
  return (
    <span className="food-chip-icon" aria-hidden>
      {tone === "likes" ? (
        <svg width="16" height="16" viewBox="0 0 16 16">
          <motion.path
            d="M3.4 8.3 6.5 11.3 12.6 4.7"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={reduce ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={reduce ? { duration: 0 } : { duration: 0.18, ease: "easeOut" }}
          />
        </svg>
      ) : (
        <motion.span
          className="text-body-sm font-semibold leading-none"
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={reduce ? { duration: 0 } : { duration: 0.18 }}
        >
          ×
        </motion.span>
      )}
    </span>
  );
}

function FoodChip({
  label,
  selected,
  tone,
  onToggle,
}: {
  label: string;
  selected: boolean;
  tone: "likes" | "dislikes";
  onToggle: () => void;
}) {
  const reduce = useReducedMotion();
  const fromTouch = useRef(false);
  return (
    <motion.button
      type="button"
      data-state={selected ? "selected" : "unselected"}
      data-tone={tone === "likes" ? "like" : "dislike"}
      aria-pressed={selected}
      onTouchStart={() => {
        fromTouch.current = true;
      }}
      onMouseDown={(event) => {
        if (fromTouch.current) return;
        event.preventDefault();
      }}
      onClick={(event) => {
        fromTouch.current = false;
        prepareFoodChipTap(event.currentTarget);
        onToggle();
      }}
      whileTap={reduce ? undefined : { scale: 0.95 }}
      transition={CHIP_SPRING}
      className="food-chip"
    >
      {selected && <ChipIcon tone={tone} reduce={reduce} />}
      {label}
    </motion.button>
  );
}

function FoodSection({
  field,
  likes,
  dislikes,
  onToggleFood,
  onAddTyped,
}: {
  field: "likes" | "dislikes";
  likes: string[];
  dislikes: string[];
  onToggleFood: (field: "likes" | "dislikes", item: FoodPickerFood) => void;
  onAddTyped: (field: "likes" | "dislikes", raw: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const flashTimer = useRef<number>(0);
  const saved = field === "likes" ? likes : dislikes;
  const title = field === "likes" ? "Likes" : "Foods to avoid";
  const placeholder = field === "likes" ? "Add a favorite" : "Add a food to avoid";
  const extras = useMemo(() => extraSavedFoods(saved, field), [field, saved]);
  const typed = query.trim();
  const visibleFoods = useMemo(
    () => (typed ? foodPickerFoods(field).filter((item) => foodPickerQueryMatch(item, query)) : openingFoods(field, saved, showAll)),
    [field, query, saved, showAll, typed],
  );
  const visibleExtras = extras.filter((item) => foodPickerQueryMatch(item, query));
  const exactMatch =
    foodPickerFoods(field).some((item) => sameFoodTerm(item.label, typed) || sameFoodTerm(item.saveAs, typed)) ||
    extras.some((item) => sameFoodTerm(item.label, typed) || sameFoodTerm(item.saveAs, typed));
  const showCustom = !!typed && !exactMatch;

  const flashSaved = () => {
    setSavedFlash(true);
    window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setSavedFlash(false), 1400);
  };

  const toggle = (item: FoodPickerFood) => {
    const wasSelected = listHasPickerFood(saved, item);
    onToggleFood(field, item);
    if (!wasSelected) flashSaved();
  };

  return (
    <section className="food-pref-section grid min-w-0 gap-4" aria-label={title} data-keyboard-scope="">
      {/* "Saved" shows beside the name, so no empty line is kept for it. */}
      <div className="flex items-baseline justify-between gap-3">
        <strong className="block text-body-sm font-semibold tracking-[-0.015em]">{title}</strong>
        <p className="flex h-[18px] shrink-0 items-center gap-1 text-caption font-medium text-muted" aria-live="polite">
          <motion.span
            className="inline-flex items-center gap-1"
            initial={false}
            animate={{ opacity: savedFlash ? 1 : 0 }}
            transition={{ duration: 0.18 }}
          >
            Saved
            <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden>
              <path d="M3.4 8.3 6.5 11.3 12.6 4.7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </motion.span>
        </p>
      </div>

      <div className="relative">
        <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
        <input
          aria-label={placeholder}
          placeholder={placeholder}
          value={query}
          maxLength={64}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape" && query) {
              event.preventDefault();
              setQuery("");
            }
            if (event.key === "Enter") {
              event.preventDefault();
              if (!typed) return;
              onAddTyped(field, typed);
              setQuery("");
              flashSaved();
            }
          }}
          className="min-h-11 w-full rounded-full border border-line bg-surface py-2 pl-10 pr-12 text-[16px] text-ink placeholder:text-muted"
        />
        <button
          type="button"
          disabled={!typed}
          data-keyboard-action=""
          aria-label={field === "likes" ? "Save favorite" : "Save food to avoid"}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (!typed) return;
            onAddTyped(field, typed);
            setQuery("");
            flashSaved();
          }}
          className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full text-action disabled:text-disabled"
        >
          <span className="grid size-8 place-items-center rounded-full bg-pale">
            <Plus size={16} aria-hidden />
          </span>
        </button>
      </div>

      <div className="food-chip-list min-w-0">
        {visibleFoods.map((item) => (
          <FoodChip
            key={item.id}
            label={item.label}
            selected={listHasPickerFood(saved, item)}
            tone={field}
            onToggle={() => toggle(item)}
          />
        ))}
        {visibleExtras.map((item) => (
          <FoodChip
            key={item.id}
            label={foodPrefLabel(item.label)}
            selected
            tone={field}
            onToggle={() => toggle(item)}
          />
        ))}
        {showCustom && (
          <FoodChip
            key={`custom-${normalizeFoodTerm(typed)}`}
            label={`Add “${typed}”`}
            selected={false}
            tone={field}
            onToggle={() => {
              onAddTyped(field, typed);
              setQuery("");
              flashSaved();
            }}
          />
        )}
      </div>
      {!typed && (
        <button
          type="button"
          aria-expanded={showAll}
          onClick={() => setShowAll((now) => !now)}
          className="min-h-11 justify-self-start px-1 text-body-sm font-semibold text-link"
        >
          {showAll ? "Show fewer" : "Show all"}
        </button>
      )}
    </section>
  );
}

/** Shared ConnecTable-style likes/dislikes editor for onboarding and Settings. */
export function FoodPrefEditor({
  dislikes,
  likes,
  onChange,
  collapsible = false,
  defaultOpen = false,
  quiet = false,
  autoSave = false,
  onLocalWrite,
  onAutoSave,
  onFlushSync,
  onFlushPlan,
  onPausePlan,
  onResumePlan,
}: Props) {
  const [open, setOpen] = useState(defaultOpen);
  const toast = useToast();
  const batch = useRef<{
    count: number;
    field: "likes" | "dislikes" | "mixed";
    snapshot: { likes: string[]; dislikes: string[] };
    lastAt: number;
  } | null>(null);
  const onAutoSaveRef = useRef(onAutoSave);
  onAutoSaveRef.current = onAutoSave;
  const onLocalWriteRef = useRef(onLocalWrite);
  onLocalWriteRef.current = onLocalWrite;
  const onFlushSyncRef = useRef(onFlushSync);
  onFlushSyncRef.current = onFlushSync;
  const onFlushPlanRef = useRef(onFlushPlan);
  onFlushPlanRef.current = onFlushPlan;
  const onPausePlanRef = useRef(onPausePlan);
  onPausePlanRef.current = onPausePlan;
  const onResumePlanRef = useRef(onResumePlan);
  onResumePlanRef.current = onResumePlan;
  const autosave = useRef(
    createFoodPrefAutosave((next) => {
      void onAutoSaveRef.current?.(next);
    }),
  );
  const savedCount = likes.length + dislikes.length;

  useEffect(() => {
    if (!autoSave) return;
    const pauseForHide = () => {
      autosave.current.cancel();
      onPausePlanRef.current?.();
      void onFlushSyncRef.current?.();
    };
    const flushForLeave = () => {
      autosave.current.flush();
      void onFlushPlanRef.current?.();
      void onFlushSyncRef.current?.();
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") pauseForHide();
      else onResumePlanRef.current?.();
    };
    const onPageHide = () => pauseForHide();
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onHide);
    onResumePlanRef.current?.();
    return () => {
      if (document.visibilityState === "hidden") pauseForHide();
      else flushForLeave();
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [autoSave]);

  const emitChange = (next: FoodPrefSnapshot) => {
    onChange(next);
    if (autoSave) {
      onLocalWriteRef.current?.(next);
      autosave.current.schedule(next);
    }
  };

  const confirmAdd = (field: "likes" | "dislikes", snapshot: { likes: string[]; dislikes: string[] }) => {
    const now = Date.now();
    if (!batch.current || now - batch.current.lastAt > BATCH_MS) {
      batch.current = { count: 1, field, snapshot, lastAt: now };
    } else {
      batch.current.count += 1;
      batch.current.lastAt = now;
      if (batch.current.field !== field) batch.current.field = "mixed";
    }
    navigator.vibrate?.(8);
    if (quiet) return;
    const current = batch.current;
    const message =
      current.count === 1
        ? current.field === "likes"
          ? "Added to likes"
          : current.field === "dislikes"
            ? "Added to foods to avoid"
            : "1 food saved"
        : `${current.count} foods saved`;
    toast(
      message,
      {
        actionLabel: "Undo",
        onAction: () => {
          emitChange(current.snapshot);
          batch.current = null;
        },
      },
      { durationMs: TOAST_MS },
    );
  };

  const toggleFood = (field: "likes" | "dislikes", item: FoodPickerFood) => {
    const saved = field === "likes" ? likes : dislikes;
    const selected = listHasPickerFood(saved, item);
    if (selected) {
      const next = saved.filter((value) => !savedMatchesPickerFood(value, item));
      emitChange(field === "likes" ? { likes: next, dislikes } : { likes, dislikes: next });
      navigator.vibrate?.(8);
      return;
    }
    const snapshot = { likes: [...likes], dislikes: [...dislikes] };
    // Nobody likes and avoids the same food, whichever name each list saved it under.
    const without = (list: string[]) => list.filter((value) => !savedMatchesPickerFood(value, item));
    const next = applyFoodPrefAdd(field === "likes" ? likes : without(likes), field === "dislikes" ? dislikes : without(dislikes), field, item.saveAs);
    const grew = (field === "likes" ? next.likes : next.dislikes).length > saved.length;
    emitChange(next);
    if (grew) confirmAdd(field, snapshot);
    else navigator.vibrate?.(8);
  };

  const addTyped = (field: "likes" | "dislikes", raw: string) => {
    const saved = field === "likes" ? likes : dislikes;
    const snapshot = { likes: [...likes], dislikes: [...dislikes] };
    const next = applyFoodPrefAdd(likes, dislikes, field, raw);
    const grew = (field === "likes" ? next.likes : next.dislikes).length > saved.length;
    emitChange(next);
    if (grew) confirmAdd(field, snapshot);
  };

  const body = (
    <div className="food-pref-editor grid min-w-0 gap-8">
      <FoodSection field="dislikes" likes={likes} dislikes={dislikes} onToggleFood={toggleFood} onAddTyped={addTyped} />
      <FoodSection field="likes" likes={likes} dislikes={dislikes} onToggleFood={toggleFood} onAddTyped={addTyped} />
    </div>
  );

  if (!collapsible) return body;

  return (
    <details
      className="min-w-0 rounded-inner border border-line bg-surface open:pb-4"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="flex min-h-[54px] cursor-pointer list-none items-center gap-2.5 px-3.5 py-2 text-body-sm font-semibold tracking-[-0.015em]">
        <Heart size={20} strokeWidth={1.75} className="shrink-0 text-action" aria-hidden />
        {/* On a narrow phone the count drops under the name instead of breaking it in two. */}
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-2">
          <span className="whitespace-nowrap">Foods to avoid and likes</span>
          <small className="whitespace-nowrap text-caption font-medium text-muted">
            {savedCount ? `${savedCount} saved` : "Optional"}
          </small>
        </span>
        <ChevronDown size={18} strokeWidth={1.75} className={`shrink-0 text-muted transition-transform duration-fast ${open ? "rotate-180" : ""}`} aria-hidden />
      </summary>
      <div className="mt-1 px-3.5">{body}</div>
    </details>
  );
}
