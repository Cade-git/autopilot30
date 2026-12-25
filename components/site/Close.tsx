"use client";

import { Plus } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { APP_NAME, PRICE_USD } from "@/lib/config";
import { Ctas } from "./Ctas";
import { Reveal } from "./Reveal";
import { spring } from "./springs";

const FAQ = [
  ["Do I need a gym?", "No. The only exercise in the plan is walking."],
  ["Do I have to count calories?", "No. Your targets are set for you and your meals are already planned and sized to fit."],
  ["What if I eat out?", "Use the Stuck Out / Fast Food list. Pick an order and it takes the place of that meal."],
  ["What if I miss a day?", "Tap once to reset without guilt. Your weigh-ins stay, and you carry on from today."],
  ["Does it work on iPhone and Android?", "Yes, and on your computer. It runs in your browser and can be added to your home screen."],
];

function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  return (
    <div className="border-b border-line">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-16 w-full items-center justify-between gap-4 text-left text-lg font-semibold tracking-[-0.02em]"
      >
        {q}
        <motion.span animate={{ rotate: open ? 45 : 0 }} transition={reduce ? { duration: 0 } : spring} className="shrink-0 text-muted">
          <Plus size={22} aria-hidden />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={reduce ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduce ? undefined : { height: 0, opacity: 0 }}
            transition={reduce ? { duration: 0 } : spring}
            className="overflow-hidden"
          >
            <p className="pb-5 text-muted">{a}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Close() {
  return (
    <>
      <section id="price" className="mx-auto grid max-w-[1200px] scroll-mt-20 gap-16 px-5 py-20 lg:grid-cols-[1.1fr_1fr] lg:gap-24 lg:px-10 lg:py-32">
        <Reveal>
          <h2 className="font-serif text-[clamp(5.5rem,17vw,12rem)] font-medium leading-[0.8] tracking-[-0.075em]">
            <span className="align-top text-[0.45em] tracking-normal">$</span>
            {PRICE_USD}
          </h2>
          <p className="mt-8 max-w-[24ch] text-2xl font-semibold leading-tight tracking-[-0.03em] lg:text-3xl">
            Once. For all 30 days of meals, lists, steps and check-ins.
          </p>
          <Ctas className="mt-8" />
        </Reveal>
        <Reveal delay={0.08}>
          <h2 className="mb-2 font-serif text-2xl font-medium tracking-[-0.035em]">Questions</h2>
          <div className="border-t border-line">
            {FAQ.map(([q, a]) => (
              <FaqItem key={q} q={q} a={a} />
            ))}
          </div>
        </Reveal>
      </section>

      <section className="bg-pine px-5 py-24 text-center text-white lg:py-36">
        <Reveal>
          <h2 className="mx-auto max-w-[12ch] text-balance font-serif text-[clamp(2.6rem,8vw,6.4rem)] font-medium leading-[0.94] tracking-[-0.045em]">Day 1 is already planned.</h2>
          <Ctas onDark className="mx-auto mt-10 flex w-full max-w-sm flex-col items-stretch sm:max-w-none sm:items-center" />
        </Reveal>
      </section>
      <footer className="bg-pine px-5 pb-[calc(32px+env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-[1120px] border-t border-white/15 pt-8 text-white">
          <p className="mb-3 font-serif text-lg font-medium tracking-[-0.04em]">{APP_NAME}</p>
          <div className="max-w-3xl [&_p]:text-white/70">
            <Disclaimer />
          </div>
        </div>
      </footer>
    </>
  );
}
