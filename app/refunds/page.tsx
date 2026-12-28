import Link from "next/link";
import { LegalPage } from "@/components/legal/LegalPage";
import { APP_NAME } from "@/lib/config";
import { isPaywallEnabled } from "@/lib/flags";

export const metadata = { title: `Refunds: ${APP_NAME}` };

/** 44px hit area without stretching wrapped legal lines. Matches Clickwrap. */
const legalLink =
  "relative z-10 -my-3 inline-flex min-h-11 min-w-11 items-center justify-center whitespace-nowrap align-middle font-semibold text-action";

/** Always available so Settings → Billing & Refunds never 404s. */
export default function RefundsPage() {
  return (
    <LegalPage
      title="Refunds"
      sections={[
        ...(isPaywallEnabled() ? [] : [["Right now", "EasyLean is free to use and paid subscriptions aren't on sale, so a free account has nothing to cancel or refund. The rest of this page is for anyone who has a paid subscription."] as [string, string]]),
        ["Cancel anytime", "Cancel anytime online · Easy refunds (support@easylean.app). Open EasyLean Settings or Account, tap Cancel subscription, then confirm on Stripe's page. You'll keep EasyLean access through the end of the period you already paid for."],
        ["Easy refunds", "Write to support@easylean.app if an EasyLean charge looks wrong or you want a refund. EasyLean makes refunds easy and replies from that address."],
        ["Where to go next", (
          <>
            Read the{" "}
            <Link href="/terms" className={legalLink}>Terms</Link>
            {" "}or manage billing in{" "}
            <Link href="/settings" className={legalLink}>Settings</Link>.
          </>
        )],
      ]}
    />
  );
}
