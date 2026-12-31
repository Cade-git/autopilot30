"use client";

import { Plus } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { BrandMark } from "@/components/ui/BrandMark";
import { Collapse } from "@/components/ui/Collapse";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { REFUND_PROMISE } from "@/lib/clickwrap";
import { APP_NAME, PRICES, SUPPORT_EMAIL } from "@/lib/config";
import { isPaywallEnabled } from "@/lib/flags";
import { CloseCtas } from "./Ctas";
import { FinePrint } from "./FinePrint";
import { Pricing } from "./Pricing";
import { Reveal } from "./Reveal";
import { spring } from "./springs";

const FAQ: [string, string][] = [
  ["Who is it not for?", "Anyone under 18, or already below a healthy weight for their height (BMI under 18.5): it won't make a plan for them. If you're pregnant or breastfeeding, have a medical condition, or have had an eating disorder, talk to a doctor first."],
  ["Do I need a gym?", "No gym required. EasyLean works whether you walk at home or already lift. The daily plan is simple meals, a step goal, and optional workouts, with no calorie counting or macro math."],
  ["Do I have to count calories or log food?", "No. Your meals are already planned and sized, so there's no food diary to fill in. You tap a meal when you've eaten it, and the app shows the calories and protein it already worked out. You can also record your weight, steps and water, or search for an extra food and log it."],
  ["Can it work around how I eat?", "Yes. In the quiz you pick a style: eat everything, mostly beef, mostly chicken, or vegetarian. You can also list foods to avoid, like pork or mushrooms, and your plan leaves out meals made with them."],
  ["How is this different from tracking apps?", "Most of those apps wait for you to look up and enter what you ate. This one plans the meals first, and you tap each one when you've eaten it."],
  ["What if I eat out?", "Use the Stuck Out / Fast Food list. The order is already written. Pick it and it takes the place of that meal."],
  ["What if I miss a day?", "Tap once to reset without guilt. Your weigh-ins stay, and you carry on from today."],
  ["Does it work on iPhone and Android?", "Yes, and on your computer. It runs in your browser and can be added to your home screen."],
  ["How does billing work?", `Yearly is $${PRICES.yearly} and renews automatically each year. Monthly is $${PRICES.monthly} and renews automatically each month. Your card is charged each time until you cancel. ${REFUND_PROMISE}.`],
];

const FREE_FAQ: [string, string][] = [
  ...FAQ.slice(0, -1),
  ["How does billing work?", "EasyLean is free right now. Create a free account with no credit card. If paid plans launch later, we'll tell you before anything changes."],
];

function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  return (
    <div className="border-b border-line">
      <h3 className="font-sans tracking-normal">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex min-h-16 w-full items-center justify-between gap-4 text-left text-lg font-semibold tracking-[-0.02em] transition-opacity duration-press active:opacity-70"
        >
          {q}
          <motion.span animate={{ rotate: open ? 45 : 0 }} transition={reduce ? { duration: 0 } : spring} className="shrink-0 text-muted">
            <Plus size={22} strokeWidth={1.75} aria-hidden />
          </motion.span>
        </button>
      </h3>
      <Collapse open={open}>
        <p className="pb-5 text-muted">{a}</p>
      </Collapse>
    </div>
  );
}

const footerLink = "inline-flex min-h-11 min-w-11 items-center px-1 underline underline-offset-2";

export function Close({ legal }: { legal: boolean }) {
  const faq = isPaywallEnabled() ? FAQ : FREE_FAQ;
  return (
    <>
      <section id="price" className="mx-auto grid max-w-[1200px] scroll-mt-0 gap-16 bg-[rgb(var(--page))] px-5 pb-16 pt-[calc(4rem+env(safe-area-inset-top))] lg:grid-cols-[1.1fr_1fr] lg:gap-24 lg:px-10 lg:pb-32 lg:pt-32">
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

      <section className="bg-pine px-5 py-16 text-center text-white lg:py-28">
        <Reveal>
          <h2 className="mx-auto landing-h2 max-w-[15ch]">Put the food diary down. Dinner's planned.</h2>
          <CloseCtas className="mx-auto mt-8 flex w-full max-w-lg flex-col items-center" />
        </Reveal>
      </section>
      <footer className="bg-pine px-5 pb-[calc(40px+env(safe-area-inset-bottom))] lg:pb-[calc(32px+env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-[1120px] border-t border-white/15 pt-8 text-white">
          <p className="mb-3 flex items-center gap-2 font-serif text-lg font-medium tracking-[-0.04em]">
            <BrandMark className="size-7" />
            {APP_NAME}
          </p>
          <FinePrint className="mb-3 text-white/90" />
          <div className="max-w-3xl [&_p]:text-white/70">
            <Disclaimer adults={false} />
          </div>
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-white/80">
            {legal && (
              <>
                <Link href="/privacy" className={footerLink}>Privacy</Link>
                <Link href="/terms" className={footerLink}>Terms</Link>
              </>
            )}
            <Link href="/refunds" className={footerLink}>Refunds</Link>
            {legal && <Link href="/consumer-health-data" className={footerLink}>Consumer Health Data Privacy Policy</Link>}
            <Link href="/support" className={footerLink}>Support</Link>
            <a href={`mailto:${SUPPORT_EMAIL}`} className={footerLink}>{SUPPORT_EMAIL}</a>
          </p>
        </div>
      </footer>
    </>
  );
}
