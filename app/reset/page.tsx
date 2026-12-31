import Link from "next/link";
import { AUTH_CARD, AUTH_MAIN, AUTH_TITLE, AuthBrand } from "@/components/account/authFrame";
import { NEW_LINK_PATH, NewPasswordForm } from "@/components/account/NewPasswordForm";
import { buttonClass } from "@/components/ui/Button";

export const metadata = { title: "Choose a new password", robots: { index: false }, referrer: "no-referrer" as const };

/** The link in the reset email opens this. The token is only used once the form is sent, so mail scanners can't use it up. */
export default async function ResetPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { token } = await searchParams;
  return (
    <main className={AUTH_MAIN}>
      <div className={AUTH_CARD}>
        <AuthBrand />
        <h1 className={`${AUTH_TITLE} mb-5`}>Choose a new password</h1>
        {typeof token === "string" ? <NewPasswordForm token={token} /> : (
          // No link to use: the one thing to do here is the main button, and it opens the form that sends a new one.
          <Link href={NEW_LINK_PATH} className={buttonClass()}>
            Ask for a new link
          </Link>
        )}
      </div>
    </main>
  );
}
