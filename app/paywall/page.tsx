import { PublicPaywall } from "@/components/site/PublicPaywall";

export const metadata = { title: "Start your plan", robots: { index: false } };

/** Public paywall after the Day-1 preview. Clickwrap stays required; demo skip never appears here. */
export default function PaywallPage() {
  return <PublicPaywall />;
}
