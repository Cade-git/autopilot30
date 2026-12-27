import { redirect } from "next/navigation";

export const metadata = { title: "Your account", robots: { index: false } };

/** Account lives in Settings now. */
export default function AccountPage() {
  redirect("/settings");
}
