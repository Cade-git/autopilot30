"use client";

import { ChevronRight, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { useInstall } from "@/components/pwa/InstallProvider";
import { BrandMark } from "@/components/ui/BrandMark";
import { APP_NAME } from "@/lib/config";

/** One small offer after the checklist. It counts as made once half of it was on screen for a second. */
export function InstallCard() {
  const { place, openOffer, seen, end } = useInstall();
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!card.current) return;
    let timer = 0;
    const observer = new IntersectionObserver(([entry]) => {
      window.clearTimeout(timer);
      if (entry.intersectionRatio >= 0.5) timer = window.setTimeout(() => { if (document.visibilityState === "visible") seen(); }, 1000);
    }, { threshold: 0.5 });
    observer.observe(card.current);
    return () => { observer.disconnect(); window.clearTimeout(timer); };
  }, [seen]);

  const inApp = place === "iphone_in_app" ? "Safari" : place === "android_in_app" ? "your browser" : null;
  const native = place === "android";
  const title = inApp ? `Open in ${inApp}` : `Keep ${APP_NAME} close`;
  return (
    <section ref={card} aria-label={title} className="surface-card animate-fade rounded-card pb-1 pl-4 pr-1 pt-1">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-serif text-lg font-medium tracking-[-0.03em]">{title}</h2>
        <button type="button" aria-label="Dismiss Home Screen suggestion" onClick={() => end("auto", true)} className="grid size-11 shrink-0 place-items-center text-muted"><X size={20} aria-hidden /></button>
      </div>
      <div className="flex items-start gap-3 pr-3">
        <BrandMark className="size-10 rounded-[10px]" />
        <p className="text-[15px] leading-snug text-muted">{inApp ? `Open ${APP_NAME} in ${inApp} to add it to your Home Screen.` : "Add it to your Home Screen and open your plan in one tap."}</p>
      </div>
      <button type="button" aria-label={native ? `Install ${APP_NAME}` : `Show me how to add ${APP_NAME} to your Home Screen`} onClick={openOffer} className="mt-1 flex min-h-11 w-full items-center justify-between pr-3 text-[15px] font-semibold text-link">
        {native ? "Install" : "Show me how"} <ChevronRight size={18} aria-hidden />
      </button>
    </section>
  );
}
