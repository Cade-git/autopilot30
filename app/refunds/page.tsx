import Link from "next/link";
import { LegalPage, LegalText } from "@/components/legal/LegalPage";
import { APP_NAME } from "@/lib/config";
import { isPaywallEnabled } from "@/lib/flags";

export const metadata = { title: `Refunds: ${APP_NAME}`, alternates: { canonical: "/refunds" } };

/** Always available so Settings → Request a refund never 404s. */
export default function RefundsPage() {
  return (
    <LegalPage
      title="Refunds"
      updated="December 29, 2026"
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
              {isPaywallEnabled()
                ? "Cancel anytime online · Easy refunds (support@easylean.app). Open EasyLean Settings or Account, tap Cancel subscription, then confirm. You'll keep EasyLean access through the end of the period you already paid for. A subscription bought in an app store is canceled in that store's subscription settings."
                : "EasyLean is free to use, and paid subscriptions aren't on sale, so there is no subscription to cancel. If paid subscriptions are offered later, this page will explain how to cancel. A subscription bought on the website would be canceled in EasyLean Settings or Account, through Stripe's billing page. A subscription bought in an app store would be canceled in that store's subscription settings. You can write to support@easylean.app with a billing question."}
            </LegalText>
          ),
        },
        {
          id: "easy-refunds",
          heading: isPaywallEnabled() ? "2. Easy refunds" : "3. Easy refunds",
          body: (
            <LegalText>
              {isPaywallEnabled()
                ? "If you want a refund of an EasyLean subscription charge, write to support@easylean.app within 14 days after that charge. EasyLean will refund that charge. When a refund is issued, access to the paid subscription ends, and the subscription is canceled so it does not renew. You can also cancel without asking for a refund. After cancellation, access continues until the end of the period already paid for. Nothing on this page limits any refund right you have under applicable law."
                : "EasyLean is free to use, and paid subscriptions are not on sale. A free account is not charged, so there is nothing to refund. If paid subscriptions are offered later, this page will state the refund window, what is refunded, and what happens to access. You can write to support@easylean.app with a billing question. Nothing on this page limits any refund right you have under applicable law."}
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
