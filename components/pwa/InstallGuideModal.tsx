import { Compass, Copy, Download, Ellipsis, Plus, Share, SquarePlus, Star } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { BrandMark } from "@/components/ui/BrandMark";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { APP_NAME } from "@/lib/config";
import { installPlace, type InstallPlace } from "@/lib/pwa";

const ANDROID = ["Tap the ⋮ menu.", "Tap “Add to Home screen” or “Install app”.", "Confirm."];

export function InstallGuideModal({ onClose, onInstall }: { onClose: () => void; onInstall?: () => void }) {
  const [place, setPlace] = useState<InstallPlace>("other");
  useEffect(() => setPlace(installPlace(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)), []);
  return (
    // Close stays in view under the steps, so on a short phone it is clear the steps scroll and how to leave.
    <Sheet title="Add to Home Screen" onClose={onClose} footer={onInstall ? undefined : <Button variant="neutral" onClick={onClose}>Close</Button>}>
      {onInstall ? (
        <>
          <p className="mb-4 text-sm text-muted">One tap and it opens like any other app.</p>
          <Button onClick={onInstall}>
            <Download size={18} aria-hidden /> Install
          </Button>
        </>
      ) : place === "other" ? (
        <ol className="space-y-2">
          {ANDROID.map((step, i) => (
            <li key={step} className="flex items-center gap-3 text-body-sm"><Number n={i + 1} />{step}</li>
          ))}
        </ol>
      ) : place === "iphone_in_app" ? (
        <OpenInSafari />
      ) : (
        <IphoneSteps topShare={place === "iphone_browser"} />
      )}
    </Sheet>
  );
}

const Number = ({ n }: { n: number }) => (
  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-tint text-sm font-bold text-action">{n}</span>
);

/**
 * Three pictures of what they will see. The pictures are drawn, so the words carry the meaning on their own:
 * a short phone drops the two plainest pictures (below 700px tall) and then the last one (below 600px), so the three steps fit.
 */
export function IphoneSteps({ topShare }: { topShare: boolean }) {
  return (
    <>
      <p className="mb-2 text-body-sm text-muted [@media(max-height:600px)]:text-sm">Then it opens like any other app, and your iPhone can show your reminders.</p>
      <ol className="space-y-2">
        <Step n={1} short title="Tap Share" note={topShare ? "It's at the top right, next to the address." : "It's at the bottom of Safari. If you don't see it, tap the three dots first."}>
          <div className="flex w-full items-center gap-2 rounded-full border border-line bg-surface px-3 py-2">
            <span className="flex-1 truncate rounded-full bg-inset px-3 py-1.5 text-center text-xs text-muted">easylean.app</span>
            <Target><Share size={20} /></Target>
            {!topShare && <span className="grid size-9 place-items-center text-muted"><Ellipsis size={20} /></span>}
          </div>
        </Step>
        <Step n={2} title="Tap Add to Home Screen" note="Scroll down in the list if it isn't there yet.">
          <div className="w-full divide-y divide-line overflow-hidden rounded-control border border-line bg-surface text-caption">
            <p className="flex items-center justify-between px-3 py-2 text-dot [@media(max-height:700px)]:hidden">Copy <Copy size={16} /></p>
            <p className="flex items-center justify-between px-3 py-2 text-dot">Add to Favorites <Star size={16} /></p>
            <p className="flex items-center justify-between bg-brand-tint px-3 py-2.5 font-semibold text-action">Add to Home Screen <SquarePlus size={18} /></p>
          </div>
        </Step>
        <Step n={3} short title="Tap Add" note={`Then open ${APP_NAME} from its new icon. You may need to sign in once more.`}>
          <div className="flex w-full items-center gap-3 rounded-control border border-line bg-surface px-3 py-2.5">
            <BrandMark className="size-10" />
            <span className="flex-1 text-sm font-semibold">{APP_NAME}</span>
            <span className="flex items-center gap-1 rounded-full bg-action px-3.5 py-1.5 text-caption font-semibold text-white"><Plus size={14} strokeWidth={3} />Add</span>
          </div>
        </Step>
      </ol>
    </>
  );
}

function Step({ n, title, note, short = false, children }: { n: number; title: string; note: string; /** Its picture is the first to go on a short phone. */ short?: boolean; children: ReactNode }) {
  return (
    <li className="rounded-inner bg-inset p-3 [@media(max-height:600px)]:p-2">
      <div className="flex items-start gap-3">
        <Number n={n} />
        <div className="min-w-0">
          <p className="font-semibold leading-7 [@media(max-height:600px)]:leading-6">{title}</p>
          <p className="text-sm text-muted [@media(max-height:600px)]:text-caption">{note}</p>
        </div>
      </div>
      <div aria-hidden className={`pointer-events-none mt-2 select-none [@media(max-height:600px)]:hidden ${short ? "[@media(max-height:700px)]:hidden" : ""}`}>{children}</div>
    </li>
  );
}

const Target = ({ children }: { children: ReactNode }) => (
  <span className="grid size-9 place-items-center rounded-full bg-action text-white ring-4 ring-brand-tint">{children}</span>
);

/** Inside Instagram and the like there is no Add to Home Screen. */
function OpenInSafari() {
  return (
    <div className="space-y-3">
      <p className="text-body-sm">You&apos;re inside another app, and it can&apos;t add {APP_NAME} to your Home Screen.</p>
      <p className="flex items-center gap-3 rounded-inner bg-inset p-3 text-body-sm"><Compass size={24} className="shrink-0 text-action" aria-hidden />Open Safari, go to easylean.app and tap this again there. If Safari asks, sign in with the same email. Everything you've saved is in your account.</p>
    </div>
  );
}
