import Link from "next/link";
import { LegalPage } from "@/components/legal/LegalPage";
import { REFUND_PROMISE } from "@/lib/clickwrap";
import { APP_NAME } from "@/lib/config";

export const metadata = { title: `Refunds: ${APP_NAME}` };

/** Always available so Settings → Billing & Refunds never 404s. */
export default function RefundsPage() {
  return (
    <LegalPage
      title="Refunds"
      sections={[
        ["Cancel anytime", `${REFUND_PROMISE}. Open EasyLean Settings or Account and tap Cancel subscription. Cancel anytime in 1 tap, and you keep EasyLean access through the period you already paid for.`],
        ["Easy refunds", "Write to support@easylean.app if an EasyLean charge looks wrong or you want a refund. EasyLean makes refunds easy and replies from that address."],
        ["Where to go next", (
          <>
            Read the{" "}
            <Link href="/terms" className="inline-flex min-h-11 min-w-11 items-center font-semibold text-action">Terms</Link>
            {" "}or manage billing in{" "}
            <Link href="/settings" className="inline-flex min-h-11 min-w-11 items-center whitespace-nowrap font-semibold text-action">Settings</Link>.
          </>
        )],
      ]}
    />
  );
}
