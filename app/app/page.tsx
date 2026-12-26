import { redirect } from "next/navigation";

export const metadata = { title: "EasyLean app", robots: { index: false } };

/** Installed and shared app links open the product, which then sends people to sign-in or Today. */
export default function AppEntryPage() {
  redirect("/today");
}
