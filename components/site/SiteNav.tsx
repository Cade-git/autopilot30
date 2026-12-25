"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { useSlidingPill } from "@/components/ui/useSlidingPill";
import { APP_NAME, PRICE_USD } from "@/lib/config";
import { useApp } from "@/lib/store";
import { demoLabel, useCheckout, useStartDemo } from "./Ctas";
import { pressSpring, tap } from "./springs";

const LINKS = [
  { id: "how", href: "#how", label: "How it works" },
  { id: "try", href: "#try", label: "Try it" },
  { id: "price", href: "#price", label: "Price" },
] as const;

const DEMO_IDS = ["try", "swap", "drive", "stall"];

export function SiteNav() {
  const { state } = useApp();
  const startDemo = useStartDemo();
  const { checkout, busy } = useCheckout();
  const reduce = useReducedMotion();
  const [showBuy, setShowBuy] = useState(false);
  const [active, setActive] = useState<(typeof LINKS)[number]["id"] | "top">("top");
  const toast = useToast();
  const nav = useSlidingPill<HTMLDivElement>("[data-nav-active='true']", active);

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const price = document.getElementById("price")?.getBoundingClientRect().top;
      if (price === undefined) return;
      const demoInThumbZone = DEMO_IDS.some((id) => {
        const rect = document.getElementById(id)?.getBoundingClientRect();
        return !!rect && rect.bottom > window.innerHeight - 150 && rect.top < window.innerHeight;
      });
      const nextShow = window.scrollY > window.innerHeight * 0.9 && price > window.innerHeight * 0.7 && !demoInThumbZone;
      setShowBuy((current) => (current === nextShow ? current : nextShow));
      document.documentElement.style.setProperty("--buy-clearance", nextShow ? "88px" : "0px");
      const marks = LINKS.map((link) => {
        const el = document.getElementById(link.id);
        return { id: link.id, top: el ? Math.abs(el.getBoundingClientRect().top - 120) : Infinity };
      });
      const nearest = marks.sort((a, b) => a.top - b.top)[0];
      const nextActive = window.scrollY < 80 ? "top" : nearest.id;
      setActive((current) => (current === nextActive ? current : nextActive));
    };
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      document.documentElement.style.setProperty("--buy-clearance", "0px");
    };
  }, []);

  // The checkout return route sends people back here when a purchase could not be confirmed.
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
      <header className="glass-nav fixed inset-x-3 top-[calc(12px+env(safe-area-inset-top))] z-40 mx-auto flex max-w-[1200px] items-center justify-between py-1.5 pl-4 pr-1.5 sm:pl-5">
        <a href="#top" className="flex min-h-11 shrink-0 items-center font-serif text-[16px] font-medium tracking-[-0.05em] sm:text-lg">
          {APP_NAME}
        </a>
        <nav aria-label="Site" className="flex items-center gap-1 text-[15px] font-semibold">
          <div ref={nav} className="relative hidden items-center md:flex">
            <span className="sled nav-sled-pill" aria-hidden />
            {LINKS.map((link) => (
              <a
                key={link.id}
                href={link.href}
                data-nav-active={active === link.id ? "true" : undefined}
                className={`relative z-10 hidden min-h-11 items-center px-3 ${link.id === "price" ? "md:flex" : "lg:flex"} ${
                  active === link.id ? "text-link" : "text-ink"
                }`}
              >
                {link.label}
              </a>
            ))}
          </div>
          <motion.button
            type="button"
            onClick={startDemo}
            disabled={!state}
            whileTap={reduce ? undefined : tap}
            transition={pressSpring}
            className="btn-action min-h-11 whitespace-nowrap rounded-full px-3 text-[13px] font-bold sm:px-5 sm:text-[15px]"
          >
            {demoLabel(state, "Try Interactive Demo")}
          </motion.button>
        </nav>
      </header>
      <motion.div
        inert={!showBuy}
        initial={false}
        animate={showBuy ? { y: 0, opacity: 1 } : { y: 96, opacity: 0 }}
        transition={reduce ? { duration: 0.15 } : { type: "spring", stiffness: 380, damping: 36, mass: 0.9 }}
        className="fixed inset-x-3 bottom-[calc(10px+env(safe-area-inset-bottom))] z-40 lg:hidden"
      >
        <div className="glass-nav p-[5px]">
          <button
            type="button"
            onClick={checkout}
            disabled={busy}
            className="btn-action flex min-h-14 w-full items-center justify-center rounded-full text-[17px] font-bold"
          >
            {busy ? "Opening…" : `Get Instant Access for $${PRICE_USD}`}
          </button>
        </div>
      </motion.div>
    </>
  );
}
