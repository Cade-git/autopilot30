import Link from "next/link";
import { LegalPage } from "@/components/legal/LegalPage";
import { APP_NAME } from "@/lib/config";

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
        ["Cancel anytime", "Cancel anytime in 1 tap · Easy refunds (support@easylean.app). Open EasyLean Settings or Account and tap Cancel subscription. You'll keep EasyLean access through the end of the period you already paid for."],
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
