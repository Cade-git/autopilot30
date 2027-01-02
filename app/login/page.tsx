import { redirect } from "next/navigation";

export const metadata = { title: "Your account", robots: { index: false } };

/** Checkout and older links still use /login. Send people to the public /signin address. */
export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") query.set(key, value);
  }
  const search = query.toString();
  redirect(search ? `/signin?${search}` : "/signin");
}
