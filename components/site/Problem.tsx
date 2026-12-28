import { Calculator, ScanBarcode, Scale } from "lucide-react";
import { APP_NAME } from "@/lib/config";
import { Reveal, Stagger, StaggerItem } from "./Reveal";

const PAINS = [
  { Icon: Scale, title: "Weighing food", text: "Every plate becomes a measuring task before you can eat." },
  { Icon: ScanBarcode, title: "Scanning barcodes", text: "Logging turns meals into a checklist you have to keep up." },
  { Icon: Calculator, title: "Macro math", text: "Calories and macros have to be added up again at every meal." },
] as const;

export function Problem() {
  return (
    <section id="problem" className="mx-auto max-w-[1200px] px-5 pb-[calc(7.5rem+env(safe-area-inset-bottom))] pt-16 lg:px-10 lg:py-24">
      <Reveal>
        <h2 className="max-w-[16ch] text-balance font-serif text-[clamp(2.15rem,5.2vw,4.2rem)] font-medium leading-[0.98] tracking-[-0.042em]">
          Calorie counting works. Until you quit.
        </h2>
        <p className="mt-4 max-w-[40rem] text-lg leading-snug text-muted lg:text-xl">
          Weighing food, scanning barcodes and doing macro math at every meal takes time, and it's easy to burn out. {APP_NAME} plans the meals first, so there's no food diary to fill in. You tell us what you like, and we show you what to eat and do each day. Tap a meal when you've eaten it.
        </p>
      </Reveal>

      <Stagger className="mt-10 grid gap-3 sm:grid-cols-3 lg:mt-12 lg:gap-4">
        {PAINS.map(({ Icon, title, text }) => (
          <StaggerItem key={title}>
            <div className="surface-card flex h-full items-start gap-3 rounded-card p-4 lg:p-5">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-pale text-action">
                <Icon size={20} aria-hidden />
              </span>
              <div className="min-w-0">
                <h3 className="font-serif text-lg font-medium tracking-[-0.03em]">{title}</h3>
                <p className="mt-1 text-[15px] leading-snug text-muted">{text}</p>
              </div>
            </div>
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  );
}
