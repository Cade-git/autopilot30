"use client";

import { ArrowDown, ChevronLeft, Copy } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { APP_NAME, SITE_URL } from "@/lib/config";
import type { InstallPlace } from "@/lib/pwa";
import { AddPicture, HOST, MenuPicture, SharePicture, ShareMenuPicture } from "./GuidePictures";

interface GuideProps {
  place: InstallPlace;
  onClose: () => void;
  /** Closed after the last step, or with the link copied. */
  onDone?: () => void;
  /** It is on screen, and not still loading. */
  onShown?: () => void;
}

/** The way to the Home Screen in the browser this page is open in. Opened by the person, from the card, Progress or Settings. */
export function HomeScreenGuide({ place, onClose, onDone = onClose, onShown }: GuideProps) {
  const first = useRef(onShown);
  useEffect(() => first.current?.(), []);
  if (place === "ios_in_app" || place === "android_in_app") return <OpenElsewhere web={place === "ios_in_app" ? "Safari" : "your browser"} onClose={onClose} onDone={onDone} />;
  if (place === "android" || place === "samsung") return <AndroidSteps samsung={place === "samsung"} onClose={onClose} onDone={onDone} />;
  if (place === "desktop") return <ComputerSteps onClose={onClose} onDone={onDone} />;
  return <IosSteps place={place} onClose={onClose} onDone={onDone} />;
}

type IosPlace = Exclude<InstallPlace, "ios_in_app" | "android_in_app" | "android" | "samsung" | "desktop">;
type Step = 1 | 2 | 3;
interface Closing { onClose: () => void; onDone: () => void }

/** Said in words, or a screen reader reads three bullets. */
const Dots = () => <b><span aria-hidden="true">•••</span><span className="sr-only">the three dots</span></b>;

/** Safari has Share in its toolbar or, in the compact one of iOS 26, behind the three dots. Both are in the words. */
const SHARE: Record<"safari" | "chrome" | "other", { text: ReactNode; help: string }> = {
  safari: {
    text: <>Tap <b>Share</b> in Safari&apos;s toolbar. If you don&apos;t see it, tap <Dots />, then <b>Share</b>.</>,
    help: "Toolbar hidden? Scroll up slightly to show it.",
  },
  chrome: {
    text: <>Tap <b>Share</b> at the end of the address bar.</>,
    help: "Address bar hidden? Scroll up slightly to show it.",
  },
  other: {
    text: <>Tap <b>Share</b>. If you don&apos;t see it, open your browser&apos;s menu, then tap <b>Share</b>.</>,
    help: "Toolbar hidden? Scroll up slightly to show it.",
  },
};

function IosSteps({ place, onClose, onDone }: { place: IosPlace } & Closing) {
  const [step, setStep] = useState<Step>(1);
  const heading = useRef<HTMLHeadingElement>(null);
  const safari = place === "iphone_safari" || place === "ipad_safari";
  const share = SHARE[safari ? "safari" : place === "ios_chrome" ? "chrome" : "other"];

  /** The sheet itself starts on its title. After that every step starts on its own heading, at the top. */
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest("dialog")?.scrollTo(0, 0);
  }, [step]);
  const go = (to: Step) => {
    moved.current = true;
    setStep(to);
  };

  const { title, text, help, picture } = {
    1: { title: "Open Share", text: share.text, help: share.help as ReactNode, picture: <SharePicture inAddressBar={place === "ios_chrome"} /> },
    2: {
      title: "Choose Add to Home Screen",
      text: <>Scroll down the Share menu and tap <b>Add to Home Screen</b>.</>,
      // Browsers other than Safari can only add it from iOS 16.4.
      help: safari ? <>Don&apos;t see it? Look under <b>View More</b>.</> : <>Don&apos;t see it? Look under <b>View More</b>, or open {HOST} in Safari.</>,
      picture: <ShareMenuPicture />,
    },
    3: {
      title: `Add ${APP_NAME}`,
      text: <>Tap <b>Add</b>, then open <b>{APP_NAME}</b> from your Home Screen.</>,
      help: <>If you see <b>Open as Web App</b>, leave it on. You may need to sign in once more.</>,
      picture: <AddPicture />,
    },
  }[step];

  return (
    <Sheet
      title="Add to Home Screen"
      onClose={onClose}
      footer={
        <>
          <div className="flex gap-2">
            {step > 1 && (
              <button type="button" aria-label="Previous step" onClick={() => go((step - 1) as Step)} className="btn-sheen grid size-[52px] shrink-0 place-items-center rounded-full border border-line text-ink">
                <ChevronLeft size={22} aria-hidden />
              </button>
            )}
            <Button onClick={() => (step === 3 ? onDone() : go((step + 1) as Step))}>{step === 3 ? "Done" : "Next"}</Button>
          </div>
          <NotNow onClick={onClose} />
        </>
      }
    >
      <p className="text-body-sm text-muted [@media(max-height:600px)]:hidden">Your day&apos;s plan is one tap away.</p>
      <div className="mb-3 mt-3 flex items-center gap-1.5 [@media(max-height:600px)]:my-2">
        {([1, 2, 3] as const).map((n) => <span key={n} aria-hidden="true" className={`h-1 w-7 rounded-full ${n <= step ? "bg-action" : "bg-line"}`} />)}
        <span aria-hidden="true" className="ml-auto text-caption text-muted">Step {step} of 3</span>
      </div>
      <div key={step} className="animate-fade">
        {picture}
        {/* The same height for every step, so Next stays under the finger and the sheet does not jump. */}
        <div className="mt-4 min-h-[136px] [@media(max-height:600px)]:mt-2 [@media(max-height:600px)]:min-h-0">
          <h3 ref={heading} tabIndex={-1} className="font-serif text-2xl font-medium leading-7 tracking-[-0.03em] outline-none [@media(max-height:600px)]:text-xl">
            <span className="sr-only">Step {step} of 3. </span>{title}
          </h3>
          <p className="mt-2 text-callout [@media(max-height:600px)]:mt-1 [@media(max-height:600px)]:text-body-sm">{text}</p>
          <p className="mt-2 text-sm text-muted [@media(max-height:600px)]:mt-1">{help}</p>
        </div>
      </div>
      {place === "iphone_safari" && (
        <p aria-hidden="true" className={`flex items-center justify-center gap-1.5 text-caption text-link [@media(max-height:700px)]:hidden ${step === 1 ? "" : "invisible"}`}>
          <ArrowDown size={14} />Safari&apos;s toolbar is usually at the bottom
        </p>
      )}
    </Sheet>
  );
}

/** Inside Instagram, TikTok, Facebook and the like there is no Add to Home Screen: the page has to move first. */
function OpenElsewhere({ web, onClose, onDone }: { web: "Safari" | "your browser" } & Closing) {
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const copy = async () => setCopied((await copyLink(box.current)) ? "yes" : "failed");
  const safari = web === "Safari";
  const close = copied === "yes" ? onDone : onClose;
  return (
    <Sheet
      title={`Open in ${web}`}
      onClose={close}
      footer={
        <>
          <p role="status" className={copied === "failed" ? "text-center text-sm" : "sr-only"}>
            {copied === "yes" ? "Link copied" : copied === "failed" ? `Couldn't copy. Type ${HOST} into ${web}.` : ""}
          </p>
          <Button onClick={() => void copy()}><Copy size={18} aria-hidden />{copied === "yes" ? "Link copied" : "Copy link"}</Button>
          <NotNow onClick={close} />
        </>
      }
    >
      <div ref={box}>
        <p className="mb-3 text-body-sm text-muted">Finish adding {APP_NAME} from {web}.</p>
        {/* The shortest screens need the room for the words. */}
        <div className="mb-4 [@media(max-height:600px)]:hidden"><MenuPicture row={safari ? "Open in Safari" : "Open in browser"} leaves /></div>
        <ol className="space-y-3 [@media(max-height:600px)]:space-y-2">
          <Line n={1}>Open this app&apos;s menu using <Dots /> or <b>Share</b>.</Line>
          {/* Instagram and Facebook say "external browser". */}
          <Line n={2}>Choose {safari && <><b>Open in Safari</b>, </>}<b>Open in browser</b> or <b>Open in external browser</b>.</Line>
        </ol>
        <p className="mt-3 text-sm text-muted">Can&apos;t find that option? Copy the link into {web}.</p>
        {/* The real browser does not share the sign-in of the app this page is open in. */}
        <p className="mt-2 text-sm text-muted">You may need to sign in again with the same email. Your plan is in your account. Then choose Add to Home Screen in Settings.</p>
      </div>
    </Sheet>
  );
}

/** Only the address of Today: nothing from the address that is open now. Some apps block the clipboard, so there is a second way. */
async function copyLink(inside: HTMLElement | null): Promise<boolean> {
  const link = new URL("/today", SITE_URL).href;
  try {
    await navigator.clipboard.writeText(link);
    return true;
  } catch {
    const field = document.createElement("textarea");
    try {
      field.value = link;
      field.readOnly = true;
      field.className = "sr-only";
      // Everything outside the open sheet is out of reach.
      (inside ?? document.body).appendChild(field);
      const before = document.activeElement;
      field.select();
      const done = document.execCommand("copy");
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
      return done;
    } catch {
      return false;
    } finally {
      field.remove();
    }
  }
}

/** Android without an install question from the browser, for instance in Firefox. */
function AndroidSteps({ samsung, onClose, onDone }: { samsung: boolean } & Closing) {
  return (
    <Sheet title="Add to Home Screen" onClose={onClose} footer={<Button onClick={onDone}>Got it</Button>}>
      <p className="mb-3 text-body-sm text-muted">Your day&apos;s plan is one tap away.</p>
      <MenuPicture row={samsung ? "Home screen" : "Add to Home screen"} lines={samsung} />
      <ol className="mt-4 space-y-3">
        {samsung ? (
          <>
            <Line n={1}>Open the menu, the three lines at the bottom.</Line>
            <Line n={2}>Choose <b>Add page to</b> or <b>Add to</b>, then <b>Home screen</b>.</Line>
          </>
        ) : (
          <>
            <Line n={1}>Open your browser menu.</Line>
            <Line n={2}>Choose <b>Install app</b> or <b>Add to Home screen</b>.</Line>
          </>
        )}
        <Line n={3}>Tap <b>Install</b> or <b>Add</b>, then open <b>{APP_NAME}</b> from your Home screen.</Line>
      </ol>
    </Sheet>
  );
}

function ComputerSteps({ onClose, onDone }: Closing) {
  return (
    <Sheet title="Add to your computer" onClose={onClose} footer={<Button onClick={onDone}>Got it</Button>}>
      <dl className="space-y-3 text-callout">
        <div>
          <dt className="font-semibold">Chrome or Edge</dt>
          <dd>Click the install icon in the address bar. If you don&apos;t see it, open the browser menu and look for <b>Install</b> or <b>Apps</b>.</dd>
        </div>
        <div>
          <dt className="font-semibold">Safari on a Mac</dt>
          <dd>Choose <b>File</b>, then <b>Add to Dock</b>.</dd>
        </div>
      </dl>
      <p className="mt-4 text-sm text-muted">Want it on your phone? Open {HOST} there, then choose Add to Home Screen in Settings.</p>
    </Sheet>
  );
}

const Line = ({ n, children }: { n: number; children: ReactNode }) => (
  <li className="flex items-start gap-3">
    <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-tint text-sm font-bold text-link">{n}</span>
    <span className="pt-0.5 text-body-sm">{children}</span>
  </li>
);

const NotNow = ({ onClick }: { onClick: () => void }) => (
  <button type="button" onClick={onClick} className="min-h-11 w-full rounded-full text-body-sm font-medium text-muted">Not now</button>
);
