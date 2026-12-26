import { Check } from "lucide-react";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { buttonClass } from "@/components/ui/Button";
import { ACCESS_COOKIE, checkAccess, restoreCodeFor } from "@/lib/server/access";
import { showRestoreCode } from "@/lib/server/restoreCode";

/** Only shows a purchase that is already recorded. Opening this page grants nothing. */
export default async function SuccessPage() {
  const cookie = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!(await checkAccess(cookie)).paid) redirect("/#price");
  const code = await restoreCodeFor(cookie);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 text-center">
      <span className="mx-auto grid size-16 animate-pop place-items-center rounded-full bg-action text-white">
        <Check size={32} strokeWidth={3} aria-hidden />
      </span>
      <h1 className="mt-6 font-serif text-[32px] font-medium leading-tight tracking-[-0.04em]">You&apos;re in!</h1>
      <p className="mb-8 mt-2 text-muted">Answer five quick questions and your 30 days are planned.</p>
      <Link href="/onboarding" className={buttonClass()}>Build my plan</Link>
      {code && (
        <p className="mt-6 text-sm text-muted">
          Save this code to open your plan on another device:
          <span className="mt-1 block select-all text-base font-bold text-ink">{showRestoreCode(code)}</span>
        </p>
      )}
      <Link href="/restore" className="mt-2 flex min-h-11 items-center justify-center text-sm font-semibold text-muted underline underline-offset-2">Manage or cancel subscription</Link>
    </main>
  );
}
