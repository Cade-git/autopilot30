import Link from "next/link";
import { LegalPage, LegalText } from "@/components/legal/LegalPage";
import { APP_NAME } from "@/lib/config";
import { isPaywallEnabled } from "@/lib/flags";

export const metadata = { title: `Refunds: ${APP_NAME}` };

/** Always available so Settings → Billing & Refunds never 404s. */
export default function RefundsPage() {
  return (
    <LegalPage
      title="Refunds"
      updated="December 28, 2026"
      sections={[
        ...(isPaywallEnabled()
          ? []
          : [
              {
                id: "right-now",
                heading: "1. Right now",
                body: (
                  <LegalText>
                    EasyLean is free to use and paid subscriptions aren't on sale, so a free account has nothing to cancel or refund. The rest of this page is for anyone who has a paid subscription.
                  </LegalText>
                ),
              },
            ]),
        {
          id: "cancel-anytime",
          heading: isPaywallEnabled() ? "1. Cancel anytime" : "2. Cancel anytime",
          body: (
            <LegalText>
              Cancel anytime online · Easy refunds (support@easylean.app). Open EasyLean Settings or Account, tap Cancel subscription, then confirm on Stripe's page. You'll keep EasyLean access through the end of the period you already paid for.
            </LegalText>
          ),
        },
        {
          id: "easy-refunds",
          heading: isPaywallEnabled() ? "2. Easy refunds" : "3. Easy refunds",
          body: (
            <LegalText>
              Write to support@easylean.app if an EasyLean charge looks wrong or you want a refund. EasyLean makes refunds easy and replies from that address.
            </LegalText>
          ),
        },
        {
          id: "where-to-go-next",
          heading: isPaywallEnabled() ? "3. Where to go next" : "4. Where to go next",
          body: (
            <p>
              Read the <Link href="/terms">Terms</Link> or manage billing in <Link href="/settings">Settings</Link>.
            </p>
          ),
        },
      ]}
    />
  );
}
