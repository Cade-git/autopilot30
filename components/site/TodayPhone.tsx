import { Check } from "lucide-react";
import Image from "next/image";
import { SAMPLE_DAY } from "./sampleDay";

/** A still picture of one planned day. Nothing in it is interactive, so it adds no script. */
export function TodayPhone() {
  return (
    <figure className="mx-auto w-full max-w-[340px] md:max-lg:max-w-[300px]">
      <div className="rounded-[44px] bg-ink p-2 shadow-phone">
        <div className="rounded-[36px] bg-canvas px-3.5 pb-5 pt-6">
          <p className="px-1 font-serif text-[22px] font-medium tracking-[-0.04em]">Today&apos;s meals</p>
          <ul className="mt-3 grid gap-2.5">
            {SAMPLE_DAY.map((meal) => (
              <li key={meal.id} className="surface-card flex items-center gap-3 rounded-[20px] p-2.5">
                <Image src={meal.photo} alt="" width={64} height={64} sizes="64px" loading="eager" className="size-16 shrink-0 rounded-[14px] object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] text-muted">{meal.slot}</p>
                  <p className="text-[15px] font-semibold leading-tight tracking-[-0.02em]">{meal.name}</p>
                </div>
                <span className={`grid size-7 shrink-0 place-items-center rounded-full ${meal.eaten ? "bg-action text-white" : "border-2 border-disabled"}`}>
                  {meal.eaten && <Check size={16} strokeWidth={3} aria-hidden />}
                  <span className="sr-only">{meal.eaten ? "Eaten" : "Up next"}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-[13px] text-muted">A sample day from the app.</figcaption>
    </figure>
  );
}
