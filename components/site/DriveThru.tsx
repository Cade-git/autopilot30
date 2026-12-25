"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useRef } from "react";
import { FAST_FOOD } from "@/lib/data/fastFood";

export function DriveThru() {
  const list = useRef<HTMLUListElement>(null);
  const slide = (direction: number) => list.current?.scrollBy({ left: direction * 386, behavior: "smooth" });
  const arrow = "grid size-12 place-items-center rounded-full border border-line bg-white hover:bg-inset";

  return (
    <section className="overflow-hidden py-24 lg:py-32">
      <div className="mx-auto max-w-[1200px] px-5 lg:px-10">
        <h2 className="max-w-[16ch] text-balance text-[clamp(2.2rem,4.8vw,4rem)] font-bold leading-none tracking-[-0.04em]">Stuck at the drive‑thru? Read this out loud.</h2>
        <p className="mt-4 max-w-[36rem] text-lg leading-snug text-muted lg:text-xl">Ten word-for-word orders, all under 600 calories. Eating out doesn&apos;t break your plan. It&apos;s in the plan.</p>
        <div className="mt-6 hidden gap-2 lg:flex">
          <button type="button" aria-label="Previous orders" onClick={() => slide(-1)} className={arrow}><ChevronLeft aria-hidden /></button>
          <button type="button" aria-label="More orders" onClick={() => slide(1)} className={arrow}><ChevronRight aria-hidden /></button>
        </div>
      </div>
      <ul
        ref={list}
        tabIndex={0}
        aria-label="Fast-food orders"
        className="mt-10 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-5 px-5 pb-6 [scrollbar-width:none] lg:scroll-px-[max(40px,calc(50%-560px))] lg:px-[max(40px,calc(50%-560px))]"
      >
        {FAST_FOOD.map((f) => (
          <li key={f.id} className="flex min-h-[270px] w-[min(82vw,370px)] shrink-0 snap-start flex-col rounded-card bg-white p-6 shadow-card">
            <p className="font-semibold text-action">{f.chain}</p>
            <p className="mt-3 text-pretty text-[23px] font-bold leading-[1.18] tracking-[-0.035em]">{f.order}</p>
            <p className="mt-auto pt-5 text-muted">about {f.calories} kcal, {f.proteinG} g protein</p>
          </li>
        ))}
      </ul>
      <p className="mx-auto max-w-[1200px] px-5 text-sm text-muted lg:px-10">Nutrition is approximate and may vary by location and customization. The chains aren&apos;t affiliated with this app.</p>
    </section>
  );
}
