"use client";

import { ArrowDown, ChevronLeft, Copy, X } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import { BrandMark } from "@/components/ui/BrandMark";
import { Button } from "@/components/ui/Button";
import { useModalDialog } from "@/components/ui/useModalDialog";
import { APP_NAME, SITE_URL } from "@/lib/config";
import { BrowserMenuPicture, StepPicture } from "./InstallIllustrations";
import "./install.css";

/** steps: an iPhone's or iPad's Safari. safari and browser: a page inside another app. menu: every other browser. */
export type GuideKind = "steps" | "safari" | "browser" | "menu";
type Step = 1 | 2 | 3;

/** Said in words, or VoiceOver reads three bullets. */
const Dots = () => <b><span aria-hidden="true">•••</span><span className="sr-only">the three dots</span></b>;

const STEPS: Record<Step, { title: string; text: ReactNode; help: ReactNode }> = {
  1: {
    title: "Open Share",
    text: <>Tap <b>Share</b> in Safari’s toolbar. If you don’t see it, tap <Dots />, then <b>Share</b>.</>,
    help: "Toolbar hidden? Scroll up slightly to show it.",
  },
  2: {
    title: "Choose Add to Home Screen",
    text: <>Scroll down the Share menu and tap <b>Add to Home Screen</b>.</>,
    help: <>Don’t see it? Look under <b>View More</b>.</>,
  },
  3: {
    title: `Add ${APP_NAME}`,
    text: <>Tap <b>Add</b>, then open <b>{APP_NAME}</b> from your Home Screen.</>,
    help: <>If you see <b>Open as Web App</b>, leave it on.</>,
  },
};

const round = "a2hs-press grid size-11 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink";
const quiet = "a2hs-press mt-1 min-h-11 w-full rounded-full text-[15px] text-muted";

export function AddToHomeSheet({ kind, onClose, onStep, topShare = false }: {
  kind: GuideKind;
  /** Share is at the top on an iPad, so the pointer to the bottom is left out. */
  topShare?: boolean;
  onClose: (how: "dismissed" | "done") => void;
  onStep?: (step: Step) => void;
}) {
  const ref = useModalDialog();
  const heading = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState<Step>(1);
  const seen = useRef(new Set<Step>());

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    ref.current?.scrollTo(0, 0);
    if (kind !== "steps" || seen.current.has(step)) return;
    seen.current.add(step);
    onStep?.(step);
  }, [kind, onStep, ref, step]);

  const dismiss = () => onClose("dismissed");
  const drag = useSwipeDown(ref, dismiss);
  const web = kind === "browser" ? "your browser" : "Safari";

  return (
    <dialog
      ref={ref}
      className="a2hs-sheet"
      aria-labelledby="a2hs-title"
      aria-describedby="a2hs-subtitle a2hs-text"
      onCancel={(e) => { e.preventDefault(); dismiss(); }}
      onClick={(e) => { if (e.target === e.currentTarget && outside(e.currentTarget, e.clientY)) dismiss(); }}
      onKeyDown={keepInside}
    >
      <div className="a2hs-grab" {...drag}>
        <div className="flex items-center gap-3">
          {kind === "steps" && step > 1
            ? <button type="button" aria-label="Previous step" className={round} onClick={() => setStep((step - 1) as Step)}><ChevronLeft size={20} aria-hidden /></button>
            : <BrandMark className="size-11 rounded-[11px]" />}
          <div className="min-w-0 flex-1">
            {kind === "steps" && (
              <>
                <h2 id="a2hs-title" className="font-sans text-[15px] font-semibold leading-snug tracking-normal">Add to Home Screen</h2>
                <p id="a2hs-subtitle" className="text-[13px] leading-snug text-muted">Your day’s plan is one tap away.</p>
              </>
            )}
          </div>
          <button type="button" aria-label={kind === "safari" || kind === "browser" ? `Close ${kind === "safari" ? "Safari" : "browser"} instructions` : "Close Home Screen guide"} className={round} onClick={dismiss}><X size={20} aria-hidden /></button>
        </div>
      </div>

      {kind === "steps" ? (
        <>
          <div className="mb-3 mt-4 flex items-center gap-1.5">
            {([1, 2, 3] as const).map((n) => <span key={n} aria-hidden="true" className={`h-1 w-7 rounded-full ${n <= step ? "bg-action" : "bg-line"}`} />)}
            <span className="ml-auto text-[13px] text-muted">Step {step} of 3</span>
          </div>
          <div key={step} className="a2hs-step">
            <StepPicture step={step} />
            <h3 ref={heading} tabIndex={-1} className="a2hs-title mt-4 font-serif"><span className="sr-only">Step {step} of 3. </span>{STEPS[step].title}</h3>
            <p id="a2hs-text" className="mt-2">{STEPS[step].text}</p>
            <p className="mt-2 text-sm text-muted">{STEPS[step].help}</p>
          </div>
          <Button className="mt-5" onClick={() => (step === 3 ? onClose("done") : setStep((step + 1) as Step))}>{step === 3 ? "Done" : "Next"}</Button>
          <button type="button" className={quiet} onClick={dismiss}>Not now</button>
          {step === 1 && !topShare && (
            <p aria-hidden="true" className="a2hs-pointer mt-1 flex items-center justify-center gap-1.5 text-[13px] text-link"><ArrowDown size={14} />Safari’s toolbar is usually at the bottom</p>
          )}
        </>
      ) : kind === "menu" ? (
        <>
          <h2 id="a2hs-title" ref={heading} tabIndex={-1} className="a2hs-title mt-4 font-serif">Add to Home Screen</h2>
          <p id="a2hs-text" className="mt-2">Open your browser menu and choose <b>Install app</b> or <b>Add to Home screen</b>.</p>
          <Button className="mt-5" onClick={() => onClose("done")}>Got it</Button>
        </>
      ) : (
        <OpenElsewhere web={web} heading={heading} onDismiss={dismiss} />
      )}
    </dialog>
  );
}

function OpenElsewhere({ web, heading, onDismiss }: { web: string; heading: RefObject<HTMLHeadingElement | null>; onDismiss: () => void }) {
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const host = new URL(SITE_URL).host;
  async function copy() {
    try {
      // Only the address of Today. Nothing from the address that is open now.
      await navigator.clipboard.writeText(new URL("/today", window.location.origin).href);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  }
  return (
    <>
      <h2 id="a2hs-title" ref={heading} tabIndex={-1} className="a2hs-title mt-4 font-serif">Open in {web}</h2>
      <p id="a2hs-subtitle" className="mt-1 text-muted">Finish adding {APP_NAME} from {web}.</p>
      <div className="mt-4"><BrowserMenuPicture label={web === "Safari" ? "Open in Safari" : "Open in browser"} /></div>
      <ol id="a2hs-text" className="mt-4 space-y-3">
        <Line n={1}>Open this app’s menu using <Dots /> or <b>Share</b>.</Line>
        <Line n={2}>{web === "Safari" ? <>Choose <b>Open in Safari</b> or <b>Open in browser</b>.</> : <>Choose <b>Open in browser</b>.</>}</Line>
      </ol>
      <p className="mt-4 text-sm text-muted">Can’t find that option? Copy the link into {web}.</p>
      <Button className="mt-5" onClick={() => void copy()}><Copy size={18} aria-hidden />{copied === "yes" ? "Link copied" : "Copy link"}</Button>
      <p aria-live="polite" className={copied === "failed" ? "mt-3 text-center text-sm" : "sr-only"}>
        {copied === "yes" ? "Link copied" : copied === "failed" ? `Couldn’t copy. Type ${host} into ${web}.` : ""}
      </p>
      <button type="button" className={quiet} onClick={onDismiss}>Not now</button>
    </>
  );
}

const Line = ({ n, children }: { n: number; children: ReactNode }) => (
  <li className="flex gap-3">
    <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-pale text-[13px] font-semibold text-link">{n}</span>
    <span>{children}</span>
  </li>
);

/** The padding belongs to the dialog too, so a click on the dialog itself is only outside when it is above or below it. */
function outside(dialog: HTMLElement, y: number): boolean {
  const box = dialog.getBoundingClientRect();
  return y < box.top || y > box.bottom;
}

/** Tab goes round inside the sheet instead of out to the browser's own buttons. */
function keepInside(event: KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== "Tab") return;
  const buttons = [...event.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled)")];
  const [first, last] = [buttons[0], buttons[buttons.length - 1]];
  if (event.shiftKey && (document.activeElement === first || !buttons.includes(document.activeElement as HTMLElement))) {
    // From the heading, back to the button before it.
    const at = document.activeElement === first ? last : buttons.filter((b) => b.compareDocumentPosition(document.activeElement!) & Node.DOCUMENT_POSITION_FOLLOWING).pop() ?? last;
    event.preventDefault();
    at.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

/** Pulling the top of the sheet down closes it. */
function useSwipeDown(sheet: RefObject<HTMLDialogElement | null>, close: () => void) {
  const from = useRef<number | null>(null);
  const move = (y: number) => {
    if (sheet.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) sheet.current.style.transform = y > 0 ? `translate3d(0, ${y}px, 0)` : "";
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => { if (!(e.target as HTMLElement).closest("button")) { from.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); } },
    onPointerMove: (e: PointerEvent<HTMLElement>) => { if (from.current !== null) move(e.clientY - from.current); },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      if (from.current === null) return;
      const far = e.clientY - from.current > 80;
      from.current = null;
      move(0);
      if (far) close();
    },
    onPointerCancel: () => { from.current = null; move(0); },
  };
}
