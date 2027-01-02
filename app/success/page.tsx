import { Check } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { buttonClass } from "@/components/ui/Button";
import { isPaywallEnabled } from "@/lib/flags";
import { checkAccess } from "@/lib/server/access";

/** Only shows a purchase that is already recorded. Opening this page grants nothing. */
export default async function SuccessPage() {
  if (!isPaywallEnabled()) redirect("/today");
  const access = await checkAccess();
  if (access !== "unreachable" && !access.paid) redirect("/#price");
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 text-center">
      <span className="mx-auto grid size-16 animate-pop place-items-center rounded-full bg-action text-white">
        <Check size={32} strokeWidth={3} aria-hidden />
      </span>
      <h1 className="mt-6 font-serif text-[32px] font-medium leading-tight tracking-[-0.04em]">You&apos;re in!</h1>
      <p className="mb-8 mt-2 text-muted">Your plan is ready. Follow the screen for the next 30 days.</p>
      <Link href="/today" className={buttonClass()}>Open my plan</Link>
      <Link href="/account" className="mt-2 flex min-h-11 items-center justify-center text-sm font-semibold text-muted underline underline-offset-2">Manage or cancel subscription</Link>
    </main>
  );
}
