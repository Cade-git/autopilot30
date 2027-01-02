import { DemoPaywall } from "@/components/demo/DemoPaywall";

export const metadata = { title: "EasyLean demo paywall", robots: { index: false, follow: false } };

/** Hidden demo paywall. The skip button exists only on this route. */
export default function DemoPaywallPage() {
  return <DemoPaywall />;
}
