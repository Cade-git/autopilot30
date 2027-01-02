"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/ui/BrandMark";
import { useToast } from "@/components/ui/Toast";
import { useSlidingPill } from "@/components/ui/useSlidingPill";
import { GET_STARTED_PATH, SIGN_IN_PATH } from "@/lib/clickwrap";
import { APP_NAME } from "@/lib/config";
import { activeSection, colorBehind, stripEnd } from "./navSpy";
import { useSignedIn } from "./SignedIn";
import { StartLink } from "./StartLink";

const LINKS = [
  { id: "how", href: "#how", label: "How it works" },
  { id: "features", href: "#features", label: "What you get" },
  { id: "price", href: "#price", label: "Price" },
] as const;

export function SiteNav() {
  const [active, setActive] = useState<(typeof LINKS)[number]["id"] | "top">("top");
  const toast = useToast();
  const signedIn = useSignedIn();
  const nav = useSlidingPill<HTMLDivElement>("[data-nav-active='true']", active);

  const cap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frame = 0;
    // The bands of the page and their colours. The colours never change, so they are read once.
    const bands = [...document.querySelectorAll<HTMLElement>(".landing section, .landing footer")].map((el) => ({ el, color: getComputedStyle(el).backgroundColor }));
    let capColor = "";
    let capEnd = "";
    const measure = () => {
      frame = 0;
      // The strip above the bar takes the colour of the band that is behind the bar, so it never reads as a haze over it.
      const boxes = bands.map(({ el, color }) => { const box = el.getBoundingClientRect(); return { top: box.top, bottom: box.bottom, color }; });
      const behind = colorBehind(boxes, 34);
      if (behind !== capColor) {
        capColor = behind;
        if (behind) cap.current?.style.setProperty("--cap", behind);
        else cap.current?.style.removeProperty("--cap");
      }
      // Where that band ends under the bar, the strip ends with it, so it never lies over the next band's colour.
      const end = stripEnd(boxes, 34, 68);
      if (end !== capEnd) {
        capEnd = end;
        if (cap.current) cap.current.style.maxHeight = end;
      }
      const scrollY = window.scrollY || document.documentElement.scrollTop;
      const marks = LINKS.map((link) => ({ id: link.id, top: document.getElementById(link.id)?.getBoundingClientRect().top ?? Infinity }));
      const nextActive = activeSection(marks, scrollY);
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
      {/* The page ends under the bar instead of showing in the gap above it and beside its round ends. */}
      <div ref={cap} aria-hidden className="landing-nav-cap pointer-events-none fixed inset-x-0 top-0 z-[39] h-[calc(68px+env(safe-area-inset-top))]" />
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
                className={`relative z-10 flex min-h-11 items-center px-3 ${
                  active === link.id ? "text-link" : "text-ink"
                }`}
              >
                {link.label}
              </a>
            ))}
          </div>
          {signedIn ? (
            <Link
              href="/today"
              className="btn-action inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-3 text-caption font-bold transition-transform duration-press active:scale-[0.978] min-[375px]:text-body-sm sm:px-5"
            >
              Open my plan
            </Link>
          ) : (
            <>
              <Link
                href={SIGN_IN_PATH}
                className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-2.5 text-caption font-bold text-ink min-[375px]:text-body-sm sm:px-3"
              >
                Log in
              </Link>
              <StartLink
                href={GET_STARTED_PATH}
                className="btn-action inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-3 text-caption font-bold transition-transform duration-press active:scale-[0.978] min-[375px]:text-body-sm sm:px-5"
              >
                Get Started
              </StartLink>
            </>
          )}
        </nav>
      </header>
    </>
  );
}
