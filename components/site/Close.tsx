import { Plus } from "lucide-react";
import Link from "next/link";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { APP_NAME, PRICE_USD } from "@/lib/config";
import { Ctas } from "./Ctas";

const FAQ = [
  ["Who is it not for?", "Anyone under 18 or over 80, or already below a healthy weight for their height (BMI under 18.5): it won't make a plan for them. If you're pregnant or breastfeeding, have a medical condition, or have had an eating disorder, talk to a doctor first."],
  ["Do I need a gym?", "No. The only exercise in the plan is walking."],
  ["Do I have to count calories?", "No. Your targets are set for you and your meals are already planned and sized to fit."],
  ["What if I eat out?", "Use the Stuck Out / Fast Food list. Pick an order and it takes the place of that meal."],
  ["What if I miss a day?", "Tap once to reset without guilt. Your weigh-ins stay, and you carry on from today."],
  ["Does it work on iPhone and Android?", "Yes, and on your computer. It runs in your browser and can be added to your home screen."],
];

export function Close({ legal }: { legal: boolean }) {
  return (
    <>
      <section id="price" className="mx-auto grid max-w-[1200px] scroll-mt-20 gap-16 px-5 py-24 lg:grid-cols-[1.1fr_1fr] lg:gap-24 lg:px-10 lg:py-36">
        <div>
          <h2 className="text-[clamp(6rem,17vw,13rem)] font-bold leading-[0.8] tracking-[-0.075em]"><span className="align-top text-[0.45em] tracking-normal">$</span>{PRICE_USD}</h2>
          <p className="mt-8 max-w-[24ch] text-2xl font-semibold leading-tight tracking-[-0.03em] lg:text-3xl">Once. For all 30 days of meals, lists, steps and check-ins.</p>
          <Ctas className="mt-8" />
        </div>
        <div>
          <h2 className="mb-2 text-2xl font-bold tracking-[-0.035em]">Questions</h2>
          <div className="divide-y divide-line border-y border-line">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group">
                <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold tracking-[-0.02em]">
                  {q}
                  <Plus size={22} className="shrink-0 text-muted transition-transform group-open:rotate-45" aria-hidden />
                </summary>
                <p className="pb-5 text-muted">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-white px-5 py-28 text-center lg:py-40">
        <h2 className="mx-auto max-w-[12ch] text-balance text-[clamp(2.8rem,8vw,7rem)] font-bold leading-[0.94] tracking-[-0.045em]">Day 1 is already planned.</h2>
        <Ctas className="mx-auto mt-10 flex w-full max-w-sm flex-col items-stretch sm:max-w-none sm:items-center" />
      </section>
      <footer className="border-t border-line px-5 pb-[calc(32px+env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-[1120px] pt-8">
          <p className="mb-3 text-lg font-bold tracking-[-0.04em]">{APP_NAME}</p>
          <div className="max-w-3xl"><Disclaimer /></div>
          {legal && (
            <p className="mt-3 flex gap-5 text-sm">
              <Link href="/privacy" className="inline-flex min-h-11 items-center underline underline-offset-2">Privacy</Link>
              <Link href="/terms" className="inline-flex min-h-11 items-center underline underline-offset-2">Terms</Link>
            </p>
          )}
        </div>
      </footer>
    </>
  );
}
