"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { buttonClass } from "@/components/ui/Button";
import { useApp } from "@/lib/store";

export default function SuccessPage() {
  const { state, setAccess } = useApp();
  const access = state?.access;

  // STUB: trusts the visit. With real payments, verify the Checkout Session first.
  useEffect(() => {
    if (access && access !== "paid") setAccess("paid");
  }, [access, setAccess]);

  return (
    <main className="mx-auto flex max-w-md min-h-dvh flex-col justify-center px-4 text-center">
      <span className="mx-auto grid size-16 animate-pop place-items-center rounded-full bg-action text-white">
        <Check size={32} strokeWidth={3} aria-hidden />
      </span>
      <h1 className="mt-6 text-[32px] font-extrabold leading-tight">You&apos;re in!</h1>
      <p className="mb-8 mt-2 text-muted">Answer five quick questions and your 30 days are planned.</p>
      <Link href="/onboarding" className={buttonClass()}>Build my plan</Link>
    </main>
  );
}
