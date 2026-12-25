import { Download } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";

const GUIDES = [
  { title: "iPhone (Safari)", steps: ["Tap the Share button.", "Scroll and tap “Add to Home Screen”.", "Tap “Add”."] },
  { title: "Android (Chrome)", steps: ["Tap the ⋮ menu.", "Tap “Add to Home screen” or “Install app”.", "Confirm."] },
];

export function InstallGuideModal({ onClose, onInstall }: { onClose: () => void; onInstall?: () => void }) {
  return (
    <Sheet title="Add to Home Screen" onClose={onClose}>
      {onInstall ? (
        <>
          <p className="mb-4 text-sm text-muted">One tap and it opens like any other app.</p>
          <Button onClick={onInstall}>
            <Download size={18} aria-hidden /> Install
          </Button>
        </>
      ) : (
        <div className="space-y-5">
          {GUIDES.map((g) => (
            <section key={g.title}>
              <h3 className="card-title mb-2">{g.title}</h3>
              <ol className="space-y-2">
                {g.steps.map((s, i) => (
                  <li key={s} className="flex items-center gap-3 text-[15px]">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-tint text-sm font-bold text-emerald-700">{i + 1}</span>
                    {s}
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
    </Sheet>
  );
}
