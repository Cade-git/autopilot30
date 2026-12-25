import { Check } from "lucide-react";
import { Dish } from "@/components/meals/Dish";
import { getMeal } from "@/lib/plan";

/** A picture of the Today screen inside a phone. Ticks appear as the hero scrolls. */
export function PhoneScreen() {
  const next = getMeal("m07");
  const later = [getMeal("m14"), getMeal("m23")];
  return (
    <div aria-hidden className="w-[300px] rounded-[52px] bg-ink p-[9px] shadow-phone ring-1 ring-white/20">
      <div className="h-[610px] overflow-hidden rounded-[44px] bg-canvas px-4 pt-3 text-ink">
        <div className="mx-auto h-6 w-24 rounded-full bg-ink" />
        <div className="mt-5 flex items-baseline justify-between">
          <p className="text-[25px] font-bold tracking-[-0.04em]">Day 7</p>
          <p className="text-sm text-muted">of 30</p>
        </div>
        <div className="mt-3 grid grid-cols-3 rounded-[20px] border border-line bg-white py-3 text-center text-xs font-semibold">
          {[["Meals", 0.34], ["Steps", 0.41], ["Weigh-in", 0.27]].map(([label, at]) => (
            <div key={label} className="flex flex-col items-center gap-1.5">
              <span className="relative size-10 rounded-full border-[5px] border-inset">
                <span className="hero-tick absolute -inset-[5px] grid place-items-center rounded-full bg-action text-white" style={{ "--at": at } as React.CSSProperties}>
                  <Check size={18} strokeWidth={3} />
                </span>
              </span>
              {label}
            </div>
          ))}
        </div>
        <div className="mt-3 rounded-[24px] border border-line bg-white p-4 shadow-card">
          <p className="text-xs font-semibold">Lunch</p>
          <div className="mt-2 flex items-center gap-3">
            <Dish meal={next} className="size-24" />
            <div>
              <p className="text-[17px] font-bold leading-[1.1] tracking-[-0.03em]">{next.name}</p>
              <p className="mt-1.5 text-xs text-muted">{next.prepMinutes} min to make</p>
            </div>
          </div>
          <div className="mt-3 grid h-11 place-items-center rounded-full bg-action text-sm font-bold text-white">Mark Eaten</div>
        </div>
        {later.map((m) => (
          <div key={m.id} className="mt-3 flex items-center gap-3 border-b border-line pb-3">
            <Dish meal={m} className="size-12" />
            <div>
              <p className="text-xs text-muted">{m.slot === "dinner" ? "Dinner" : "Snack"}</p>
              <p className="text-sm font-semibold leading-tight">{m.name}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
