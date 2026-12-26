import { redirect } from "next/navigation";

/** Hidden filming entry. Keeps the public demo CTA flow unchanged. */
export default function DemoEntryPage() {
  redirect("/?demo=1");
}
