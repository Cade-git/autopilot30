import { APP_NAME } from "@/lib/config";
import { HeroCtas } from "./Ctas";
import { InteractivePhone } from "./InteractivePhone";

export function Hero() {
  return (
    <section className="landing-glow relative overflow-hidden px-4 pb-10 pt-[calc(76px+env(safe-area-inset-top))] lg:px-10 lg:pb-20 lg:pt-28">
      <div className="mx-auto grid max-w-[1200px] items-start gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(280px,0.95fr)] lg:items-center lg:gap-12">
        <div>
          <p className="eyebrow">{APP_NAME}</p>
          <h1 className="display mt-2 max-w-[18ch] text-balance">
            No macro counting. No{"\u00A0"}gym required. Just follow the screen for 30 days.
          </h1>
          <p className="mt-3 max-w-[34rem] text-[17px] leading-snug text-muted lg:mt-5 lg:text-xl">
            Here's what to eat. Here's what to do. Works with or without a gym — {APP_NAME} handles meals, grocery list, steps, and drive-thru orders.
          </p>
          <HeroCtas className="mt-4 lg:mt-7" />
        </div>

        <div id="try" className="relative scroll-mt-28">
          <p className="mb-2 text-center text-[13px] font-semibold text-muted lg:text-left">A live Today screen. Tap Mark Eaten.</p>
          <InteractivePhone />
        </div>
      </div>
    </section>
  );
}
