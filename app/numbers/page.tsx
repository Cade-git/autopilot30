import type { Metadata } from "next";
import { NumbersScreen } from "@/components/personal/NumbersScreen";

export const metadata: Metadata = { title: "Why these numbers", robots: { index: false } };

export default function NumbersPage() {
  return <NumbersScreen />;
}
