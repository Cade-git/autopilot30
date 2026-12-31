import { Check, ShoppingCart } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import { APP_NAME } from "@/lib/config";
import { GALLERY, SAMPLE_DAY, SAMPLE_LIST, SAMPLE_ORDER } from "./sampleDay";

const dinner = SAMPLE_DAY[3];

const STEPS: { title: string; text: string; picture: ReactNode }[] = [
  {
    title: "Tell us your goal",
    text: "Take a short quiz about your goal, your day, and how you like to eat.",
    picture: (
      <ul className="flex flex-wrap gap-2 text-sm font-semibold">
        {["Lightly active", "Eat everything", "3 meals + snack"].map((answer) => (
          <li key={answer} className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-pale px-3 text-link">
            <Check size={16} strokeWidth={2.5} aria-hidden /> {answer}
          </li>
        ))}
      </ul>
    ),
  },
  {
    title: "Get your plan, groceries included",
    text: "See 30 days of meals sized for you, with the shopping list already written.",
    picture: (
      <div>
        <p className="flex items-center gap-2 text-[15px] font-semibold"><ShoppingCart size={18} className="text-action" aria-hidden /> Your list</p>
        <p className="mt-1.5 text-[15px] leading-normal text-muted">{SAMPLE_LIST.join(", ")}</p>
      </div>
    ),
  },
  {
    title: "Just follow along",
    text: "Open the app, make what's on the screen, and tap it when you've eaten.",
    picture: (
      <div className="flex items-center gap-3">
        <Image src={dinner.photo} alt="" width={56} height={56} sizes="56px" className="size-14 rounded-[14px] object-cover" />
        <p className="min-w-0 flex-1 text-[15px] font-semibold leading-tight">{dinner.name}<span className="mt-0.5 block text-[13px] font-normal text-muted">Dinner, about {dinner.minutes} minutes</span></p>
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-action text-white"><Check size={18} strokeWidth={3} aria-hidden /></span>
      </div>
    ),
  },
];

const FEATURES: { title: string; text: string; example?: string }[] = [
  { title: "Your own recipes, in a few taps", text: "Paste a link or the text of a recipe you already love, check the details, and it can join your plan and your grocery list." },
  { title: "A grocery list that keeps up", text: "It's written from your meals. Swap one, and the list changes with it." },
  { title: "Fast food, already figured out", text: "Stuck out? Pick an order that's written for you and it takes the place of that meal.", example: `${SAMPLE_ORDER.chain}: ${SAMPLE_ORDER.order}` },
  { title: "Targets that keep up with you", text: "Your check-ins and weigh-ins shape your next targets, and the app tells you what changed and why." },
];

export function Solution() {
  return (
    <>
      <section id="how" className="scroll-mt-6 px-5 py-12 lg:px-10 lg:py-28">
        <div className="mx-auto max-w-[1120px]">
          <h2 className="landing-h2 max-w-[18ch]">{APP_NAME} does the planning. You do the eating.</h2>
          <ol className="mt-9 grid gap-4 lg:mt-14 lg:grid-cols-3 lg:gap-5">
            {STEPS.map(({ title, text, picture }, i) => (
              <li key={title} className="surface-card flex flex-col rounded-card p-5 md:max-lg:flex-row md:max-lg:items-center md:max-lg:gap-8 md:max-lg:p-6 lg:p-7">
                <div className="min-w-0 md:max-lg:flex-1">
                  <h3 className="text-balance font-serif text-2xl font-medium leading-tight tracking-[-0.035em]"><span className="text-action">{i + 1}.</span> {title}</h3>
                  <p className="mb-5 mt-2 text-callout text-muted md:max-lg:mb-0">{text}</p>
                </div>
                <div className="mt-auto border-t border-line pt-4 md:max-lg:mt-0 md:max-lg:w-[300px] md:max-lg:shrink-0 md:max-lg:border-l md:max-lg:border-t-0 md:max-lg:pl-8 md:max-lg:pt-0">{picture}</div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="features" className="scroll-mt-6 bg-surface px-5 py-12 lg:px-10 lg:py-28">
        <div className="mx-auto max-w-[1120px]">
          <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
            <div>
              <h2 className="landing-h2 max-w-[12ch]">Meals you&apos;ll actually like</h2>
              <p className="mt-4 max-w-[34rem] text-[17px] leading-normal text-muted lg:text-lg">
                Normal food with short ingredient lists. Tell us what you don&apos;t eat and we&apos;ll plan around it. Not in the mood for something? Swap it.
              </p>
            </div>
            <ul className="grid grid-cols-3 gap-2.5 lg:gap-3.5">
              {GALLERY.map((meal) => (
                <li key={meal.id} className="photo-well overflow-hidden rounded-inner lg:rounded-card">
                  <Image src={meal.photo} alt={meal.alt} width={384} height={384} sizes="(min-width: 1024px) 200px, (min-width: 768px) 38vw, 30vw" className="aspect-square w-full scale-[1.22] object-cover" />
                </li>
              ))}
            </ul>
          </div>
          <ul className="mt-10 grid gap-x-10 md:grid-cols-2 lg:mt-20 lg:gap-x-16">
            {FEATURES.map(({ title, text, example }) => (
              <li key={title} className="border-t border-line py-5 lg:py-8">
                <h3 className="text-balance font-serif text-2xl font-medium leading-tight tracking-[-0.035em]">{title}</h3>
                <p className="mt-2 max-w-[34rem] text-[17px] leading-normal text-muted">{text}</p>
                {example && <p className="mt-3 max-w-[34rem] text-[15px] font-medium leading-normal">{example}</p>}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[13px] leading-normal text-muted">
            Nutrition is approximate and may vary by location and customization. The chains aren&apos;t affiliated with this app.
          </p>
        </div>
      </section>
    </>
  );
}
