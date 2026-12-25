"use client";

import { APP_NAME } from "@/lib/config";
import { Ctas } from "./Ctas";
import { InteractivePhone } from "./InteractivePhone";

export function Hero() {
  return (
    <section className="landing-glow relative overflow-hidden px-4 pb-10 pt-[calc(84px+env(safe-area-inset-top))] lg:px-10 lg:pb-20 lg:pt-28">
      <div className="mx-auto grid max-w-[1200px] items-start gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(280px,0.95fr)] lg:items-center lg:gap-12">
        <div>
          <p className="text-sm font-semibold tracking-[-0.01em] text-action">{APP_NAME}</p>
          <h1 className="mt-2 max-w-[18ch] text-balance font-serif text-[clamp(1.85rem,7.6vw,2.35rem)] font-medium leading-[1.04] tracking-[-0.045em] lg:text-[clamp(3.1rem,5.2vw,4.6rem)]">
            No gym. No macro counting. Just follow the screen for 30 days.
          </h1>
          <p className="mt-3 max-w-[34rem] text-[17px] leading-snug text-muted lg:mt-5 lg:text-xl">
            Here's what to eat. Here's what to do. {APP_NAME} handles everything — meals, grocery list, steps, and drive-thru orders. No food diary. No plate photos.
          </p>
          <Ctas className="mt-4 lg:mt-7" />
        </div>

        <div id="try" className="relative scroll-mt-28">
          <p className="mb-2 text-center text-sm font-semibold text-muted lg:text-left">A live peek of Today. Tap Mark Eaten.</p>
          <div className="hero-phone-peek lg:max-h-none lg:overflow-visible">
            <InteractivePhone />
          </div>
        </div>
      </div>
    </section>
  );
}
