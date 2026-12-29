"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BrandMark } from "@/components/ui/BrandMark";
import { useToast } from "@/components/ui/Toast";
import { useSlidingPill } from "@/components/ui/useSlidingPill";
import { GET_STARTED_PATH, SIGN_IN_PATH } from "@/lib/clickwrap";
import { APP_NAME } from "@/lib/config";
import { isPaywallEnabled } from "@/lib/flags";
import { FREE_ACCOUNT_NOTE, scrollToPrice } from "./Ctas";
import { pressSpring, tap } from "./springs";

const LINKS = [
  { id: "how", href: "#how", label: "How it works" },
  { id: "try", href: "#try", label: "Try it" },
  { id: "price", href: "#price", label: "Price" },
] as const;

const DEMO_IDS = ["try", "swap", "drive", "stall"];

export function SiteNav() {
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
      const scrollY = window.scrollY || document.documentElement.scrollTop;
      const nextShow = scrollY > window.innerHeight * 0.9 && price > window.innerHeight * 0.7 && !demoInThumbZone;
      setShowBuy((current) => (current === nextShow ? current : nextShow));
      const marks = LINKS.map((link) => {
        const el = document.getElementById(link.id);
        return { id: link.id, top: el ? Math.abs(el.getBoundingClientRect().top - 120) : Infinity };
      });
      const nearest = marks.sort((a, b) => a.top - b.top)[0];
      const nextActive = scrollY < 80 ? "top" : nearest.id;
      setActive((current) => (current === nextActive ? current : nextActive));
    };
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(measure);
    };
    measure();
    if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    window.visualViewport?.addEventListener("resize", onScroll);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.visualViewport?.removeEventListener("resize", onScroll);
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
      <header className="glass-nav landing-nav fixed inset-x-3 top-[calc(12px+env(safe-area-inset-top))] z-40 mx-auto flex max-w-[1200px] items-center justify-between gap-2 overflow-hidden py-1.5 pl-3 pr-1.5 sm:pl-5">
        <a href="#top" className="flex min-h-11 min-w-0 shrink items-center gap-2 font-serif text-[16px] font-medium tracking-[-0.05em] sm:text-lg">
          <BrandMark className="size-7 shrink-0" />
          <span className="truncate">{APP_NAME}</span>
        </a>
        <nav aria-label="Site" className="flex shrink-0 items-center gap-1 text-[15px] font-semibold">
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
          <Link
            href={SIGN_IN_PATH}
            className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-2.5 text-[13px] font-bold text-ink sm:px-3 sm:text-[15px]"
          >
            Log in
          </Link>
          <motion.div whileTap={reduce ? undefined : tap} transition={pressSpring}>
            <Link
              href={GET_STARTED_PATH}
              className="btn-action inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-3 text-[13px] font-bold sm:px-5 sm:text-[15px]"
            >
              Get Started
            </Link>
          </motion.div>
        </nav>
      </header>
      <motion.div
        inert={!showBuy}
        initial={false}
        animate={showBuy ? { y: 0, opacity: 1 } : { y: "100%", opacity: 0 }}
        transition={reduce ? { duration: 0.15 } : { type: "spring", stiffness: 240, damping: 28, mass: 0.9 }}
        className={`fixed inset-x-0 bottom-0 z-40 lg:hidden ${showBuy ? "" : "pointer-events-none"}`}
      >
        <div className="px-3 pb-[calc(10px+env(safe-area-inset-bottom))] pt-2">
          <div className="glass-nav landing-nav mx-auto max-w-[448px] p-[5px]">
            <button
              type="button"
              onClick={scrollToPrice}
              className="btn-action flex min-h-14 w-full items-center justify-center rounded-full text-[17px] font-bold"
            >
              {isPaywallEnabled() ? "Start Your Plan" : "Start Free"}
            </button>
            {!isPaywallEnabled() && (
              <p className="px-3 pb-1.5 pt-1 text-center text-[13px] font-semibold text-muted">{FREE_ACCOUNT_NOTE}</p>
            )}
          </div>
        </div>
      </motion.div>
    </>
  );
}
