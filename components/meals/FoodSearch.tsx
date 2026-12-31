"use client";

import { Check, Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import type { FoodHit } from "@/lib/data/foods";
import { SERVING_MULTIPLIERS, type ServingMultiplier } from "@/lib/logic/loggedFood";
import { useApp } from "@/lib/store";
import { TINT_BUTTON } from "./buttonLooks";

const round = (n: number) => Math.round(n);

const EXAMPLE_SEARCHES = ["Rotisserie chicken", "Greek yogurt", "Eggs", "Chipotle bowl", "Avocado"] as const;

export function FoodSearch({ date }: { date: string }) {
  const app = useApp();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<FoodHit[]>([]);
  const [status, setStatus] = useState<"loading" | "done" | "failed">("done");
  const [attempt, setAttempt] = useState(0);
  const [multiplier, setMultiplier] = useState<ServingMultiplier>(1);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      setStatus("done");
      return;
    }
    let stale = false;
    setStatus("loading");
    const handle = window.setTimeout(async () => {
      let foods: FoodHit[] | null = null;
      try {
        const res = await fetch(`/api/foods/search?q=${encodeURIComponent(q)}`, { cache: "no-store" });
        if (res.ok) foods = ((await res.json()) as { foods?: FoodHit[] }).foods ?? [];
      } catch {
        // Offline. Said below, so it doesn't look like a food nobody has.
      }
      if (stale) return;
      setHits(foods ?? []);
      setStatus(foods ? "done" : "failed");
    }, 300);
    return () => {
      stale = true;
      window.clearTimeout(handle);
    };
  }, [query, attempt]);

  function log(hit: FoodHit) {
    const id = `${hit.id}-${Date.now()}`;
    app.logFood(date, {
      id,
      name: hit.name,
      brand: hit.brand || undefined,
      servingSize: hit.servingSize,
      multiplier,
      calories: hit.calories * multiplier,
      proteinG: hit.proteinG * multiplier,
      carbs: hit.carbs * multiplier,
      fat: hit.fat * multiplier,
      fiber: hit.fiber * multiplier,
      source: hit.source,
    });
    toast(`Logged ${hit.name} to Today.`, { actionLabel: "Undo", onAction: () => app.removeLoggedFood(date, id) });
  }

  return (
    <div className="space-y-3">
      <label className="relative block lg:max-w-xl">
        <span className="sr-only">Search foods</span>
        {/* Above the field, which is its own layer. While a search runs the glass turns into a ring: nothing moves. */}
        <span className="pointer-events-none absolute left-4 top-1/2 z-10 grid size-[18px] -translate-y-1/2 place-items-center text-muted" aria-hidden>
          {status === "loading" ? <span className="size-4 animate-spin rounded-full border-2 border-line border-t-accent" /> : <Search size={18} strokeWidth={1.75} />}
        </span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search foods, brands, ingredients"
          className="glass min-h-12 w-full rounded-full py-3 pl-11 pr-12 text-base text-ink placeholder:text-muted"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setQuery("")}
            className="absolute right-1 top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full text-muted"
          >
            <X size={18} aria-hidden />
          </button>
        )}
      </label>
      {query.trim().length >= 2 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Serving size">
          {SERVING_MULTIPLIERS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={multiplier === value}
              onClick={() => setMultiplier(value)}
              className={`relative inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full px-3.5 text-sm font-semibold ${
                multiplier === value ? "text-link" : "btn-sheen border border-line text-ink"
              }`}
            >
              {/* The chosen size is filled and ticked, so it is not told by color alone. */}
              {multiplier === value && <span className="nav-sled-pill absolute inset-0" aria-hidden />}
              {multiplier === value && <Check size={16} strokeWidth={2.75} className="relative" aria-hidden />}
              <span className="relative">{value}×</span>
            </button>
          ))}
        </div>
      )}
      {query.trim() === "" && (
        <div className="space-y-2.5">
          <p className="px-1 text-caption text-muted">Search USDA foods and brands, then tap + Log. Your planned meals stay the default. This is only for extras.</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Example food searches">
            {EXAMPLE_SEARCHES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => setQuery(example)}
                className="btn-sheen min-h-11 min-w-11 rounded-full border border-line px-3.5 text-sm font-semibold text-ink transition-transform duration-press active:scale-[0.978]"
              >
                {example}
              </button>
            ))}
          </div>
        </div>
      )}
      {/* Said, not drawn: a line that came and went moved the results up and down on every pause in typing. */}
      <p role="status" className="sr-only">{status === "loading" ? "Searching…" : ""}</p>
      {status === "failed" && (
        <Card className="px-5 py-8 text-center">
          <p role="alert" className="font-semibold">No connection. Try again.</p>
          <Button variant="outline" size="md" className="mt-3" onClick={() => setAttempt(attempt + 1)}>Try again</Button>
        </Card>
      )}
      {status === "done" && query.trim().length >= 2 && hits.length === 0 && (
        <Card className="px-5 py-8 text-center">
          <p className="font-semibold">No foods matched</p>
          <p className="mt-1 text-sm text-muted">Try a simpler name, like “chicken” or “yogurt”.</p>
        </Card>
      )}
      <ul className={`grid grid-cols-[minmax(0,1fr)] gap-2 transition-opacity duration-fast lg:grid-cols-2 lg:gap-3 ${status === "loading" ? "opacity-60" : ""}`}>
        {hits.map((hit) => (
          <li key={hit.id}>
            <Card className="flex h-full items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 break-words font-semibold leading-snug">{hit.name}</p>
                <p className="line-clamp-2 break-words text-sm text-muted min-[360px]:line-clamp-1">
                  {[hit.brand, hit.servingSize].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-0.5 text-caption tabular-nums text-muted">
                  {round(hit.calories * multiplier)} kcal · {round(hit.proteinG * multiplier)}P · {round(hit.carbs * multiplier)}C · {round(hit.fat * multiplier)}F
                </p>
              </div>
              <button
                type="button"
                onClick={() => log(hit)}
                className={`${TINT_BUTTON} shrink-0 max-[359px]:px-3`}
              >
                + Log
              </button>
            </Card>
          </li>
        ))}
      </ul>
      {/* Under the results it is about. The link's tap area is tall, its line is not. */}
      {hits.some((hit) => hit.source === "off") && (
        <p className="px-1 text-micro text-muted">
          Some results from{" "}
          <a href="https://world.openfoodfacts.org" className="relative -my-3 inline-flex min-h-11 items-center align-middle font-semibold text-link underline underline-offset-2" target="_blank" rel="noreferrer">
            Open Food Facts
          </a>
          {" "}(ODbL).
        </p>
      )}
    </div>
  );
}
