"use client";

import Link from "next/link";
import { useStartDemo } from "@/components/landing/Ctas";
import { Faq } from "@/components/landing/Faq";
import { Hero } from "@/components/landing/Hero";
import { PricingCard } from "@/components/landing/PricingCard";
import { StepsPreview } from "@/components/landing/StepsPreview";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { APP_NAME } from "@/lib/config";
import { useApp } from "@/lib/store";

export default function LandingPage() {
  const { state } = useApp();
  const startDemo = useStartDemo();
  return (
    <>
      <header className="flex min-h-14 items-center justify-between px-4 pt-[env(safe-area-inset-top)]">
        <span className="text-lg font-extrabold tracking-tight">{APP_NAME}</span>
        <button type="button" onClick={startDemo} disabled={!state} className="min-h-11 px-2 text-sm font-semibold text-brand-dark">Demo</button>
      </header>
      {state?.profile && (
        <Link href="/today" className="mx-4 mb-2 flex min-h-11 items-center justify-center rounded-control bg-ink px-4 text-sm font-semibold text-white">
          Continue my plan
        </Link>
      )}
      <main className="space-y-12 pb-10">
        <Hero />
        <StepsPreview />
        <PricingCard />
        <Faq />
      </main>
      <footer className="border-t border-line px-4 pb-[calc(32px+env(safe-area-inset-bottom))] pt-6"><Disclaimer /></footer>
    </>
  );
}
