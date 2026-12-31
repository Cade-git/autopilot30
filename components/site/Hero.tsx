import { APP_NAME } from "@/lib/config";
import { HeroCtas } from "./Ctas";
import { TodayPhone } from "./TodayPhone";

export function Hero() {
  return (
    <section className="px-5 pb-16 pt-[calc(96px+env(safe-area-inset-top))] lg:px-10 lg:pb-28 lg:pt-36">
      <div className="mx-auto grid max-w-[1120px] items-center gap-8 md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] md:gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:gap-16">
        <div className="min-w-0">
          <h1 className="max-w-[8.2em] text-balance font-serif text-[clamp(2.1rem,10.4vw,2.9rem)] font-medium leading-[1.02] tracking-[-0.045em] lg:text-[clamp(3.6rem,5.6vw,4.9rem)]">
            Skip the food tracking. Your meals are planned.
          </h1>
          <p className="mt-4 max-w-[33rem] text-pretty text-callout leading-normal text-muted lg:mt-6 lg:text-xl">
            Tracking food burns people out. {APP_NAME} plans 30 days of meals for your goal, and you just follow along. No food diary to fill in.
          </p>
          <p className="mt-3 text-[17px] font-semibold lg:text-xl">No gym required.</p>
          <HeroCtas className="mt-6 lg:mt-8" />
        </div>
        <TodayPhone />
      </div>
    </section>
  );
}
