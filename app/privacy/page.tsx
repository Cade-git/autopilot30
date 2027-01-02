import { notFound } from "next/navigation";
import { LegalMarkdownPage } from "@/components/legal/LegalPage";
import { APP_NAME } from "@/lib/config";
import { business } from "@/lib/server/business";
import { PRIVACY_MARKDOWN } from "./content";

export const metadata = { title: `Privacy: ${APP_NAME}`, alternates: { canonical: "/privacy" } };

export default function PrivacyPage() {
  if (!business()) notFound();
  return <LegalMarkdownPage source={PRIVACY_MARKDOWN} />;
}
