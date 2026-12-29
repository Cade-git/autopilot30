"use client";

import { ChevronDown, Heart, Plus, Search, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import {
  applyFoodPrefAdd,
  foodPrefLabel,
  foodSuggestions,
  sameFoodTerm,
} from "@/lib/logic/foodPrefs";

interface Props {
  dislikes: string[];
  likes: string[];
  onChange: (next: { dislikes: string[]; likes: string[] }) => void;
  /** Onboarding wraps the editor in the collapsible Favorites and dislikes card. */
  collapsible?: boolean;
  /** Start the onboarding accordion expanded so Step 6 is filled in on first paint. */
  defaultOpen?: boolean;
  /** Horizontal chip scroll on the mobile onboarding step. */
  scrollSuggestions?: boolean;
}

function FoodSection({
  field,
  likes,
  dislikes,
  onChange,
  scrollSuggestions,
}: {
  field: "likes" | "dislikes";
  likes: string[];
  dislikes: string[];
  onChange: (next: { dislikes: string[]; likes: string[] }) => void;
  scrollSuggestions: boolean;
}) {
  const [query, setQuery] = useState("");
  const [savedOpen, setSavedOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const saved = field === "likes" ? likes : dislikes;
  const title = field === "likes" ? "Foods you love" : "Foods you dislike";
  const placeholder = field === "likes" ? "Add a favorite" : "Add a dislike";
  const suggestions = useMemo(
    () => foodSuggestions(query, field, [...likes, ...dislikes]),
    [query, field, likes, dislikes],
  );
  const typed = query.trim();
  const exactMatch = suggestions.some((term) => sameFoodTerm(term, typed));
  const showCustom = !!typed && !exactMatch;

  const add = (raw: string) => {
    const value = raw.trim();
    if (!value) return;
    onChange(applyFoodPrefAdd(likes, dislikes, field, value));
    setQuery("");
    setHighlight(-1);
    inputRef.current?.focus();
  };

  const remove = (value: string) => {
    const next = saved.filter((item) => item !== value);
    if (!next.length) setSavedOpen(false);
    onChange(field === "likes" ? { likes: next, dislikes } : { likes, dislikes: next });
  };

  return (
    <section className="grid min-w-0 gap-2.5" aria-label={title}>
      <div className="flex min-h-[38px] items-center justify-between gap-3">
        <strong className="text-[15px] font-semibold tracking-[-0.015em]">{title}</strong>
        {saved.length > 0 && (
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-1 text-[13px] font-medium text-muted"
            aria-expanded={savedOpen}
            onClick={() => setSavedOpen((open) => !open)}
          >
            {saved.length} saved
            <ChevronDown size={15} className={`transition-transform duration-200 ${savedOpen ? "rotate-180" : ""}`} aria-hidden />
          </button>
        )}
      </div>

      {savedOpen && saved.length > 0 && (
        <div className="flex flex-wrap gap-2 rounded-[18px] bg-page p-3">
          {saved.map((item) => (
            <button
              key={item}
              type="button"
              aria-label={`Remove ${foodPrefLabel(item)}`}
              onClick={() => remove(item)}
              className="inline-flex min-h-11 min-w-11 items-center gap-1.5 rounded-full bg-action px-3.5 text-sm font-semibold text-white"
            >
              {foodPrefLabel(item)}
              <X size={14} aria-hidden />
            </button>
          ))}
        </div>
      )}

      <div className="relative">
        <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
        <input
          ref={inputRef}
          aria-label={placeholder}
          placeholder={placeholder}
          value={query}
          maxLength={64}
          autoComplete="off"
          onChange={(event) => {
            setQuery(event.target.value);
            setHighlight(-1);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setHighlight((current) =>
                event.key === "ArrowDown" ? Math.min(current + 1, suggestions.length - 1) : Math.max(current - 1, -1),
              );
            }
            if (event.key === "Escape" && query) {
              event.preventDefault();
              setQuery("");
              setHighlight(-1);
            }
            if (event.key === "Enter") {
              event.preventDefault();
              add(highlight >= 0 ? suggestions[highlight] ?? query : query);
            }
          }}
          className="min-h-11 w-full rounded-full border border-line bg-surface py-2 pl-10 pr-12 text-[16px] text-ink placeholder:text-detail"
        />
        <button
          type="button"
          disabled={!query.trim()}
          data-keyboard-action=""
          aria-label={field === "likes" ? "Save favorite" : "Save dislike"}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => add(highlight >= 0 ? suggestions[highlight] ?? query : query)}
          className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full text-action disabled:text-disabled"
        >
          <span className="grid size-8 place-items-center rounded-full bg-pale">
            <Plus size={16} aria-hidden />
          </span>
        </button>
      </div>

      <div
        className={`flex content-start items-start gap-2 ${
          scrollSuggestions
            ? "min-h-11 flex-nowrap overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] sm:min-h-[89px] sm:flex-wrap sm:overflow-visible"
            : "min-h-[89px] flex-wrap"
        }`}
      >
        {suggestions.map((term, index) => (
          <button
            key={term}
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => add(term)}
            className={`inline-flex h-11 min-h-11 shrink-0 items-center rounded-full border px-3.5 text-sm font-semibold ${
              highlight === index ? "border-action bg-pale text-link outline outline-2 outline-action" : "btn-sheen border-line text-ink"
            }`}
          >
            {term}
          </button>
        ))}
        {showCustom && (
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => add(typed)}
            className="inline-flex h-11 min-h-11 shrink-0 items-center gap-1 rounded-full bg-pale px-3.5 text-sm font-semibold text-link"
          >
            <Plus size={15} aria-hidden />
            Add “{typed}”
          </button>
        )}
      </div>
    </section>
  );
}

/** Shared ConnecTable-style likes/dislikes editor for onboarding and Settings. */
export function FoodPrefEditor({ dislikes, likes, onChange, collapsible = false, defaultOpen = false, scrollSuggestions = false }: Props) {
  const [open, setOpen] = useState(defaultOpen);
  const savedCount = likes.length + dislikes.length;
  const body = (
    <div className="grid min-w-0 gap-5">
      <FoodSection field="likes" likes={likes} dislikes={dislikes} onChange={onChange} scrollSuggestions={scrollSuggestions} />
      <FoodSection field="dislikes" likes={likes} dislikes={dislikes} onChange={onChange} scrollSuggestions={scrollSuggestions} />
    </div>
  );

  if (!collapsible) return body;

  return (
    <details
      className="min-w-0 rounded-[17px] border border-line bg-surface open:pb-4"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="flex min-h-[54px] cursor-pointer list-none items-center gap-2.5 px-3.5 text-[15px] font-semibold tracking-[-0.015em]">
        <Heart size={19} className="text-action" aria-hidden />
        <span>Favorites and dislikes</span>
        <small className="ml-auto whitespace-nowrap text-[13px] font-medium text-muted">
          {savedCount ? `${savedCount} saved` : "Optional"}
        </small>
        <ChevronDown size={18} className={`text-muted transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden />
      </summary>
      <div className="mx-3.5 mt-1">{body}</div>
    </details>
  );
}
