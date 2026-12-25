"use client";

import { useEffect, useState } from "react";
import { APP_NAME, PRICE_USD } from "@/lib/config";
import { useApp } from "@/lib/store";
import { useCheckout, useStartDemo } from "./Ctas";

export function SiteNav() {
  const { state } = useApp();
  const startDemo = useStartDemo();
  const { checkout, busy } = useCheckout();
  const [showBuy, setShowBuy] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const price = document.getElementById("price")!.getBoundingClientRect().top;
      setShowBuy(window.scrollY > window.innerHeight * 1.5 && price > window.innerHeight * 0.7);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const demoLabel = state?.profile ? "Open my plan" : "Free demo";
  return (
    <>
      <header className="fixed inset-x-3 top-[calc(12px+env(safe-area-inset-top))] z-40 mx-auto flex max-w-[1200px] items-center justify-between rounded-full border border-line bg-white/95 py-1.5 pl-5 pr-1.5 shadow-nav backdrop-blur-xl backdrop-saturate-150">
        <a href="#top" className="flex min-h-11 items-center text-lg font-bold tracking-[-0.045em]">{APP_NAME}</a>
        <nav aria-label="Site" className="flex items-center gap-1 text-[15px] font-semibold">
          <a href="#how" className="hidden min-h-11 items-center px-4 hover:text-action md:flex">How it works</a>
          <a href="#price" className="hidden min-h-11 items-center px-4 hover:text-action md:flex">Price</a>
          <button type="button" onClick={startDemo} disabled={!state} className="min-h-11 rounded-full bg-action px-5 font-bold text-white hover:bg-action-dark">{demoLabel}</button>
        </nav>
      </header>
      {/* Phones: keep the purchase one thumb-tap away while no other buy button is on screen. */}
      <div
        inert={!showBuy}
        className={`fixed inset-x-3 bottom-[calc(10px+env(safe-area-inset-bottom))] z-40 transition-[transform,opacity] duration-300 lg:hidden ${showBuy ? "" : "translate-y-24 opacity-0"}`}
      >
        <button type="button" onClick={checkout} disabled={busy} className="mx-auto flex min-h-14 w-full max-w-md items-center justify-center rounded-full bg-ink text-[17px] font-bold text-white shadow-phone ring-1 ring-white/25">
          {busy ? "Opening…" : `Get Instant Access for $${PRICE_USD}`}
        </button>
      </div>
    </>
  );
}
