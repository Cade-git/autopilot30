import Link from "next/link";
import { NewPasswordForm } from "@/components/account/NewPasswordForm";

export const metadata = { title: "Choose a new password", robots: { index: false }, referrer: "no-referrer" as const };

/** The link in the reset email opens this. The token is only used once the form is sent, so mail scanners can't use it up. */
export default async function ResetPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { token } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
      <h1 className="mb-6 text-[32px] font-extrabold leading-tight">Choose a new password</h1>
      {typeof token === "string" ? <NewPasswordForm token={token} /> : (
        <Link href="/signin" className="inline-flex min-h-11 items-center font-semibold text-action">
          Ask for a new link
        </Link>
      )}
    </main>
  );
}
