"use client";

import { motion, useReducedMotion } from "motion/react";
import { useMemo, useState } from "react";
import { SlidingPills } from "@/components/ui/SlidingPills";
import { FAST_FOOD } from "@/lib/data/fastFood";
import { Reveal } from "./Reveal";
import { pillSpring } from "./springs";

export function DriveThru() {
  const reduce = useReducedMotion();
  const chains = useMemo(() => Array.from(new Set(FAST_FOOD.map((f) => f.chain))), []);
  const [chain, setChain] = useState(chains[0]);
  const order = FAST_FOOD.find((f) => f.chain === chain) ?? FAST_FOOD[0];

  return (
    <section id="drive" className="overflow-hidden py-20 lg:py-28">
      <div className="mx-auto max-w-[1200px] px-5 lg:px-10">
        <Reveal>
          <h2 className="max-w-[16ch] text-balance font-serif text-[clamp(2.15rem,4.8vw,3.8rem)] font-medium leading-none tracking-[-0.04em]">
            Stuck at the drive‑thru? The order is already written.
          </h2>
          <p className="mt-4 max-w-[36rem] text-lg leading-snug text-muted lg:text-xl">
            {FAST_FOOD.length} word-for-word orders from {chains.length} chains, each about 600 calories or less. Read one out loud. Pick it in the app and it takes the place of that meal.
          </p>
        </Reveal>

        <div className="mt-8">
          <SlidingPills
            items={chains.map((name) => ({ id: name, label: name }))}
            value={chain}
            onChange={setChain}
            layoutId="drive-chain"
            ariaLabel="Filter by chain"
            role="group"
            scroll
          />
        </div>

        <motion.article
          key={order.id}
          initial={reduce ? false : { opacity: 0.4, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={reduce ? { duration: 0.15 } : pillSpring}
          className="surface-card mt-6 rounded-card p-6 lg:p-8"
        >
          <p className="text-sm font-semibold text-action">Say this at the speaker</p>
          <h3 className="mt-2 font-serif text-[28px] font-medium leading-tight tracking-[-0.04em]">{order.chain}</h3>
          <p className="mt-3 text-lg leading-snug">{order.order}</p>
          <p className="mt-4 tabular-nums text-muted">
            about {order.calories} kcal · {order.proteinG} g protein
          </p>
          {order.tip && <p className="mt-3 rounded-control bg-pale px-3 py-2 text-sm font-medium text-action">Tip: {order.tip}</p>}
        </motion.article>
        <p className="mt-6 text-sm text-muted">
          Nutrition is approximate and may vary by location and customization. The chains aren't affiliated with this app.
        </p>
      </div>
    </section>
  );
}
