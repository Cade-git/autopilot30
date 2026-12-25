import { cookies } from "next/headers";
import Link from "next/link";
import { RestoreForm } from "@/components/onboarding/RestoreForm";
import { ACCESS_COOKIE, checkAccess, restoreCodeFor } from "@/lib/server/access";
import { showRestoreCode } from "@/lib/server/restoreCode";

export const metadata = { title: "Use your plan on another device", robots: { index: false } };

/** Buyers see their code here; everyone else can enter one. */
export default async function RestorePage() {
  const cookie = (await cookies()).get(ACCESS_COOKIE)?.value;
  const code = await restoreCodeFor(cookie);
  const paidButNoCode = !code && (await checkAccess(cookie)).paid;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
      <h1 className="font-serif text-[32px] font-medium leading-tight tracking-[-0.04em]">{code ? "Your restore code" : "Already bought it?"}</h1>
      {code ? (
        <>
          <p className="mt-2 text-muted">Open this page on your other device and enter this code. Keep it private: it opens your purchase.</p>
          <p className="surface-card mt-6 select-all rounded-control p-4 text-center text-xl font-bold tabular-nums">{showRestoreCode(code)}</p>
          <p className="mt-4 text-sm text-muted">Your meals and weigh-ins stay on the device where you logged them. A new device starts with a new plan.</p>
          <Link href="/today" className="mt-6 flex min-h-11 items-center justify-center font-semibold text-action">Back to my plan</Link>
        </>
      ) : (
        <>
          {paidButNoCode && <p role="status" className="mt-2 rounded-control bg-brand-tint p-3 text-sm">This device already has access. We couldn&apos;t load its code just now, so try again in a minute.</p>}
          <RestoreForm />
        </>
      )}
    </main>
  );
}
