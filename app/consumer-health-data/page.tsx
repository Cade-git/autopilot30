import { notFound } from "next/navigation";
import { LegalMarkdownPage } from "@/components/legal/LegalPage";
import { APP_NAME } from "@/lib/config";
import { business } from "@/lib/server/business";
import { CONSUMER_HEALTH_DATA_MARKDOWN } from "./content";

export const metadata = { title: `Consumer Health Data Privacy Policy: ${APP_NAME}`, alternates: { canonical: "/consumer-health-data" } };

export default function ConsumerHealthDataPage() {
  if (!business()) notFound();
  return <LegalMarkdownPage source={CONSUMER_HEALTH_DATA_MARKDOWN} />;
}
