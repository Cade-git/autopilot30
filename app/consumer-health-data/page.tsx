import { notFound } from "next/navigation";
import { InsightsSwitch } from "@/components/insights/lazy";
import { LegalMarkdownPage } from "@/components/legal/LegalPage";
import { APP_NAME } from "@/lib/config";
import { business } from "@/lib/server/business";
import { CONSUMER_HEALTH_DATA_MARKDOWN } from "./content";

export const metadata = { title: `Consumer Health Data Privacy Policy: ${APP_NAME}`, alternates: { canonical: "/consumer-health-data" } };

export default function ConsumerHealthDataPage() {
  if (!business()) notFound();
  return (
    <>
      <LegalMarkdownPage source={CONSUMER_HEALTH_DATA_MARKDOWN} />
      <InsightsSwitch className="mx-auto max-w-2xl border-t border-line px-5 pb-10 pt-3" />
    </>
  );
}
