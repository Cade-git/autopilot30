import { redirect } from "next/navigation";

export const metadata = { title: "EasyLean filming", robots: { index: false, follow: false } };

/** Hidden Day-12 Creator / Filming Mode. Keeps the public sales page unchanged. */
export default function FilmEntryPage() {
  redirect("/?film=1");
}
