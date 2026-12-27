"use client";

import { Search, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import type { FoodHit } from "@/lib/data/foods";
import { SERVING_MULTIPLIERS, type ServingMultiplier } from "@/lib/logic/loggedFood";
import { useApp } from "@/lib/store";

const round = (n: number) => Math.round(n);

const EXAMPLE_SEARCHES = ["Rotisserie chicken", "Greek yogurt", "Eggs", "Chipotle bowl", "Avocado"] as const;

export function FoodSearch({ date }: { date: string }) {
  const app = useApp();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<FoodHit[]>([]);
  const [busy, setBusy] = useState(false);
  const [multiplier, setMultiplier] = useState<ServingMultiplier>(1);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      return;
    }
    const handle = window.setTimeout(async () => {
      setBusy(true);
      try {
        const res = await fetch(`/api/foods/search?q=${encodeURIComponent(q)}`, { cache: "no-store" });
        const json = res.ok ? ((await res.json()) as { foods?: FoodHit[] }) : { foods: [] };
        setHits(json.foods ?? []);
      } catch {
        setHits([]);
      } finally {
        setBusy(false);
      }
    }, 300);
    return () => window.clearTimeout(handle);
  }, [query]);

  function log(hit: FoodHit) {
    app.logFood(date, {
      id: `${hit.id}-${Date.now()}`,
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
    toast(`Logged ${hit.name} to Today.`);
  }

  return (
    <div className="space-y-3">
      <label className="relative block">
        <span className="sr-only">Search foods</span>
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search foods, brands, ingredients"
          className="glass min-h-12 w-full rounded-full py-3 pl-11 pr-12 text-[16px] text-ink placeholder:text-detail"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setQuery("")}
            className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full text-muted"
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
              className={`min-h-11 min-w-11 rounded-full px-3.5 text-sm font-semibold ${
                multiplier === value ? "bg-pale text-link" : "btn-sheen border border-line text-ink"
              }`}
            >
              {value}×
            </button>
          ))}
        </div>
      )}
      {query.trim() === "" && (
        <div className="space-y-2.5">
          <p className="px-1 text-[13px] leading-5 text-muted">Search USDA foods and brands, then tap + Log. Your planned meals stay the default — this is only for extras.</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Example food searches">
            {EXAMPLE_SEARCHES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => setQuery(example)}
                className="btn-sheen min-h-11 min-w-11 rounded-full border border-line px-3.5 text-sm font-semibold text-ink transition-transform duration-150 active:scale-[0.97]"
              >
                {example}
              </button>
            ))}
          </div>
        </div>
      )}
      {busy && <p className="text-sm text-muted">Searching…</p>}
      {!busy && query.trim().length >= 2 && hits.length === 0 && (
        <Card className="px-5 py-8 text-center">
          <p className="font-semibold">No foods matched</p>
          <p className="mt-1 text-sm text-muted">Try a simpler name, like “chicken” or “yogurt”.</p>
        </Card>
      )}
      {hits.some((hit) => hit.source === "off") && (
        <p className="px-1 text-xs text-muted">
          Some results from{" "}
          <a href="https://world.openfoodfacts.org" className="inline-flex min-h-11 items-center font-semibold text-action underline" target="_blank" rel="noreferrer">
            Open Food Facts
          </a>
          {" "}(ODbL).
        </p>
      )}
      <ul className="space-y-2">
        {hits.map((hit) => (
          <li key={hit.id}>
            <Card className="flex items-center gap-3 rounded-[22px] py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{hit.name}</p>
                <p className="truncate text-sm text-muted">
                  {[hit.brand, hit.servingSize].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-0.5 text-[13px] tabular-nums text-muted">
                  {round(hit.calories * multiplier)} kcal · {round(hit.proteinG * multiplier)}P · {round(hit.carbs * multiplier)}C · {round(hit.fat * multiplier)}F
                </p>
              </div>
              <button
                type="button"
                onClick={() => log(hit)}
                className="btn-action min-h-11 min-w-11 shrink-0 rounded-full px-4 text-sm font-semibold"
              >
                + Log
              </button>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
