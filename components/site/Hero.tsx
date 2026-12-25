"use client";

import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import { APP_NAME } from "@/lib/config";
import { Ctas } from "./Ctas";
import { PhoneScreen } from "./PhoneScreen";
import { useScrollProgress } from "./useScrollProgress";

/** x, y: px from the phone. s: size. d: scroll point where it is pulled in. */
const WORRIES: { text: string; x: number; y: number; s: number; d: number; behind?: boolean }[] = [
  { text: "What's for dinner?", x: -235, y: -205, s: 1.15, d: 0.02 },
  { text: "Is bread bad?", x: 232, y: -262, s: 0.95, d: 0.05 },
  { text: "How much protein?", x: 268, y: -92, s: 1.1, d: 0.08 },
  { text: "Which gym?", x: -250, y: 18, s: 1, d: 0.1 },
  { text: "Do I have to weigh chicken?", x: 225, y: 82, s: 0.92, d: 0.12 },
  { text: "What do I buy?", x: -228, y: 158, s: 1.12, d: 0.06 },
  { text: "Should I eat even less?", x: 215, y: 236, s: 1.05, d: 0.14 },
  { text: "Can I order out?", x: -205, y: 282, s: 0.95, d: 0.16 },
  { text: "Keto?", x: -150, y: -318, s: 0.8, d: 0.04, behind: true },
  { text: "Meal prep Sunday?", x: 150, y: -345, s: 0.78, d: 0.09, behind: true },
  { text: "Start Monday?", x: 330, y: 165, s: 0.75, d: 0.13, behind: true },
];

export function Hero() {
  const ref = useRef<HTMLElement>(null);
  useScrollProgress(ref, "pinned");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onScroll = () => {
      const p = -el.getBoundingClientRect().top / Math.max(1, el.offsetHeight - window.innerHeight);
      el.dataset.half = p > 0.37 ? "late" : "early";
    };
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      el.style.setProperty("--mx", ((e.clientX / window.innerWidth) * 2 - 1).toFixed(3));
      el.style.setProperty("--my", ((e.clientY / window.innerHeight) * 2 - 1).toFixed(3));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const moves = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (moves) el.addEventListener("pointermove", onPointer);
    return () => {
      window.removeEventListener("scroll", onScroll);
      el.removeEventListener("pointermove", onPointer);
    };
  }, []);

  return (
    <section ref={ref} className="hero">
      <div className="hero-stage">
        <div className="hero-glow" />
        <div className="hero-light" />

        <div className="hero-open inset-x-5 top-24 text-white lg:inset-x-auto lg:left-[max(40px,calc(50vw-600px))] lg:top-1/2 lg:w-[min(560px,46vw)] lg:-translate-y-1/2">
          <div className="lg:-mt-[230px]">
            <h1 className="text-balance text-[clamp(2.2rem,11.4vw,2.9rem)] lg:text-[clamp(3.4rem,6.2vw,5.4rem)] font-bold leading-[0.96] tracking-[-0.042em]">Lose weight without thinking about it.</h1>
            <p className="mt-4 max-w-[30rem] lg:mt-5 text-lg leading-snug text-white/80 lg:text-xl">
              {APP_NAME} picks your meals, writes your grocery list and sets your steps. No gym. No macro counting. Just follow the screen for 30 days.
            </p>
            <Ctas onDark className="mt-6 lg:mt-7" />
          </div>
        </div>

        <div aria-hidden>
          {WORRIES.map((w) => (
            <div
              key={w.text}
              className={`worry ${w.behind ? "behind" : ""}`}
              style={{ "--x": w.x, "--y": w.y, "--s": w.s, "--z": w.behind ? 0.4 : w.s, "--d": w.d, "--blur": w.behind ? "1.5px" : "0px" } as CSSProperties}
            >
              <span className="rounded-full border border-white/50 bg-white/90 px-5 py-3 text-[17px] font-semibold tracking-[-0.02em] text-ink shadow-[0_18px_40px_-14px_rgba(0,0,0,0.5)]">{w.text}</span>
            </div>
          ))}
        </div>
        <div className="hero-phone"><PhoneScreen /></div>

        <div className="hero-close inset-x-5 top-24 text-center lg:inset-x-auto lg:left-[max(40px,calc(50vw-600px))] lg:top-[34%] lg:w-[min(540px,44vw)] lg:text-left">
          <h2 className="text-balance text-[clamp(2.4rem,5.6vw,4.8rem)] font-bold leading-[0.98] tracking-[-0.042em]">Every answer, on one screen.</h2>
          <p className="mx-auto mt-4 max-w-[26rem] text-lg text-muted lg:mx-0 lg:text-xl">Open it. Do what it says. Get on with your day.</p>
        </div>
      </div>
    </section>
  );
}
