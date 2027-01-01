import type { Metadata } from "next";
import { Join } from "@/components/household/Join";

export const metadata: Metadata = { title: "Join a household", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default function JoinPage() {
  return <Join />;
}
