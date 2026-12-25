import { Check, ClipboardList, ShoppingCart, Smartphone } from "lucide-react";
import { Card } from "@/components/ui/Card";

const STEPS = [
  { Icon: ClipboardList, title: "Take the 30-second quiz", text: "We set your calorie, protein, and step targets for you." },
  { Icon: ShoppingCart, title: "Buy the list, eat the meals", text: "5–10 minute high-protein meals and a tap-to-check grocery list." },
  { Icon: Smartphone, title: "Tap through your day", text: "Check off meals, steps, and your weigh-in. Watch the 7-day trend." },
];

const INSIDE = [
  "Done-for-you 30-day meal plan",
  "1-tap meal swaps",
  "Fast-food bailout orders",
  "Auto grocery list",
  "7-day weight trend",
  "Add to your home screen",
];

export function StepsPreview() {
  return (
    <>
      <section className="px-4">
        <h2 className="screen-title mb-3">How it works</h2>
        <ol className="space-y-3">
          {STEPS.map(({ Icon, title, text }, i) => (
            <li key={title}>
              <Card className="flex gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-control bg-brand-tint text-brand-dark"><Icon size={22} aria-hidden /></span>
                <div>
                  <h3 className="card-title">{i + 1}. {title}</h3>
                  <p className="mt-1 text-sm text-muted">{text}</p>
                </div>
              </Card>
            </li>
          ))}
        </ol>
      </section>
      <section className="px-4">
        <h2 className="screen-title mb-3">What&apos;s inside</h2>
        <ul className="space-y-3">
          {INSIDE.map((item) => (
            <li key={item} className="flex items-center gap-3">
              <Check size={20} strokeWidth={3} className="shrink-0 text-brand" aria-hidden /> {item}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
