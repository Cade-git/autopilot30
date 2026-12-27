"use client";

import { Plus } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { BrandMark } from "@/components/ui/BrandMark";
import { Collapse } from "@/components/ui/Collapse";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { APP_NAME } from "@/lib/config";
import { isPaywallEnabled } from "@/lib/flags";
import { CloseCtas } from "./Ctas";
import { Pricing } from "./Pricing";
import { Reveal } from "./Reveal";
import { spring } from "./springs";

const FAQ: [string, string][] = [
  ["Who is it not for?", "Anyone under 18 or over 80, or already below a healthy weight for their height (BMI under 18.5): it won't make a plan for them. If you're pregnant or breastfeeding, have a medical condition, or have had an eating disorder, talk to a doctor first."],
  ["Do I need a gym?", "No gym required. EasyLean works whether you walk at home or already lift. The daily plan is simple meals, a step goal, and optional workouts — with no calorie counting or macro math."],
  ["Do I have to count calories or log food?", "No. Your meals are already planned and sized. You don't weigh food, count macros, or snap photos of every plate."],
  ["How is this different from tracking apps?", "Those apps wait for you to record what you ate. This one tells you what to eat and what to do, then you follow the screen."],
  ["What if I eat out?", "Use the Stuck Out / Fast Food list. The order is already written. Pick it and it takes the place of that meal."],
  ["What if I miss a day?", "Tap once to reset without guilt. Your weigh-ins stay, and you carry on from today."],
  ["Does it work on iPhone and Android?", "Yes, and on your computer. It runs in your browser and can be added to your home screen."],
  ["How does billing work?", "Yearly is $39.99 and renews each year. Monthly is $12.99 and renews each month. Cancel anytime in 1 tap · Easy refunds (support@easylean.app)."],
];

const FREE_FAQ: [string, string][] = [
  ...FAQ.slice(0, -1),
  ["Do I need to pay or start a trial?", "No trial. Just create a free account after the quick quiz (Google or email) so the plan saves across devices. No card needed."],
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
      <Collapse open={open}>
        <p className="pb-5 text-muted">{a}</p>
      </Collapse>
    </div>
  );
}

export function Close({ legal }: { legal: boolean }) {
  const faq = isPaywallEnabled() ? FAQ : FREE_FAQ;
  return (
    <>
      <section id="price" className="mx-auto grid max-w-[1200px] scroll-mt-0 gap-16 bg-[rgb(var(--page))] px-5 pb-20 pt-[calc(5rem+env(safe-area-inset-top))] lg:grid-cols-[1.1fr_1fr] lg:gap-24 lg:px-10 lg:pb-32 lg:pt-32">
        <Pricing />
        <Reveal delay={0.08}>
          <h2 className="mb-2 font-serif text-2xl font-medium tracking-[-0.035em]">Questions</h2>
          <div className="border-t border-line">
            {faq.map(([q, a]) => (
              <FaqItem key={q} q={q} a={a} />
            ))}
          </div>
        </Reveal>
      </section>

      <section className="bg-pine px-5 py-24 text-center text-white lg:py-36">
        <Reveal>
          <h2 className="mx-auto max-w-[14ch] text-balance font-serif text-[clamp(2.6rem,8vw,6.4rem)] font-medium leading-[0.94] tracking-[-0.045em]">Just follow the screen. You're good.</h2>
          <CloseCtas className="mx-auto mt-10 flex w-full max-w-sm flex-col items-stretch sm:max-w-none sm:items-center" />
        </Reveal>
      </section>
      <footer className="bg-pine px-5 pb-[calc(112px+env(safe-area-inset-bottom))] lg:pb-[calc(32px+env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-[1120px] border-t border-white/15 pt-8 text-white">
          <p className="mb-3 flex items-center gap-2 font-serif text-lg font-medium tracking-[-0.04em]">
            <BrandMark className="size-7" />
            {APP_NAME}
          </p>
          <div className="max-w-3xl [&_p]:text-white/70">
            <Disclaimer />
          </div>
          {legal && (
            <p className="mt-3 flex gap-5 text-sm text-white/80">
              <Link href="/privacy" className="inline-flex min-h-11 min-w-11 items-center px-1 underline underline-offset-2">Privacy</Link>
              <Link href="/terms" className="inline-flex min-h-11 min-w-11 items-center px-1 underline underline-offset-2">Terms</Link>
            </p>
          )}
        </div>
      </footer>
    </>
  );
}
