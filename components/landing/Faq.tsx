import { ChevronDown } from "lucide-react";

const FAQ = [
  ["Do I need a gym?", "No."],
  ["Do I have to count calories?", "No, your targets are set for you and your meals are already planned."],
  ["What if I eat out?", "Use the Stuck Out / Fast Food bailout list."],
  ["Does it work on iPhone and Android?", "Yes, it runs in your browser and can be added to your home screen."],
];

export function Faq() {
  return (
    <section className="px-4">
      <h2 className="screen-title mb-3">Questions</h2>
      <div className="divide-y divide-line rounded-card border border-line bg-white shadow-card">
        {FAQ.map(([q, a]) => (
          <details key={q} className="group px-4">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 font-medium">
              {q}
              <ChevronDown size={20} className="shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <p className="pb-4 text-muted">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
