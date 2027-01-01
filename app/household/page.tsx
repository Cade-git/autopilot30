import type { Metadata } from "next";
import { HouseholdScreen } from "@/components/household/HouseholdScreen";

export const metadata: Metadata = { title: "Household", robots: { index: false, follow: false } };

export default function HouseholdPage() {
  return <HouseholdScreen />;
}
