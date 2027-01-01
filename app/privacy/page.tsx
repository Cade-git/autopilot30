import { notFound } from "next/navigation";
import { InsightsSwitch } from "@/components/insights/lazy";
import { LegalMarkdownPage } from "@/components/legal/LegalPage";
import { APP_NAME } from "@/lib/config";
import { business } from "@/lib/server/business";
import { PRIVACY_MARKDOWN } from "./content";

export const metadata = { title: `Privacy: ${APP_NAME}`, alternates: { canonical: "/privacy" } };

export default function PrivacyPage() {
  if (!business()) notFound();
  return (
    <>
      <LegalMarkdownPage source={PRIVACY_MARKDOWN} />
      <InsightsSwitch className="mx-auto max-w-2xl border-t border-line px-5 pb-10 pt-3" />
    </>
  );
}
