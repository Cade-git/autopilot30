"use client";

import { useEffect, useState } from "react";
import { APP_NAME, PRICE_USD } from "@/lib/config";
import { useApp } from "@/lib/store";
import { useToast } from "@/components/ui/Toast";
import { demoLabel, useCheckout, useStartDemo } from "./Ctas";

export function SiteNav() {
  const { state } = useApp();
  const startDemo = useStartDemo();
  const { checkout, busy } = useCheckout();
  const [showBuy, setShowBuy] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const price = document.getElementById("price")?.getBoundingClientRect().top;
      if (price === undefined) return; // a last scroll event can land while the page is closing
      setShowBuy(window.scrollY > window.innerHeight * 1.5 && price > window.innerHeight * 0.7);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // The checkout return route sends people back here when a purchase could not be confirmed.
  const toast = useToast();
  useEffect(() => {
    const result = new URLSearchParams(window.location.search).get("checkout");
    if (result !== "retry" && result !== "unpaid") return;
    window.history.replaceState(null, "", "/#price");
    toast(
      result === "retry"
        ? "We couldn't confirm your payment just now. Open the return page again in a minute."
        : "We couldn't find a payment from this browser.",
    );
  }, [toast]);

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-40 border-b border-line bg-canvas pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex min-h-16 max-w-[1200px] items-center justify-between px-5 lg:min-h-[72px] lg:px-10">
        <a href="#top" className="flex min-h-11 items-center text-2xl font-bold tracking-[-0.045em]">{APP_NAME}</a>
        <nav aria-label="Site" className="flex items-center gap-1 text-[15px] font-semibold">
          <a href="#how" className="hidden min-h-11 items-center px-4 hover:text-action md:flex">How it works</a>
          <a href="#price" className="hidden min-h-11 items-center px-4 hover:text-action md:flex">Price</a>
          <button type="button" onClick={startDemo} disabled={!state} className="press glass-blue min-h-11 rounded-full bg-action px-5 font-bold text-white">{demoLabel(state, "Free demo")}</button>
        </nav>
        </div>
      </header>
      {/* Phones: keep the purchase one thumb-tap away while no other buy button is on screen. */}
      <div
        inert={!showBuy}
        className={`fixed inset-x-3 bottom-[calc(10px+env(safe-area-inset-bottom))] z-40 transition-[transform,opacity] duration-300 lg:hidden ${showBuy ? "" : "translate-y-24 opacity-0"}`}
      >
        <button type="button" onClick={checkout} disabled={busy} className="mx-auto flex min-h-14 w-full max-w-md items-center justify-center press glass-dark rounded-full bg-ink text-[17px] font-bold text-white">
          {busy ? "Opening…" : `Get Instant Access for $${PRICE_USD}`}
        </button>
      </div>
    </>
  );
}
