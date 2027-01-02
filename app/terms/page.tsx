import { notFound } from "next/navigation";
import { LegalMarkdownPage } from "@/components/legal/LegalPage";
import { APP_NAME } from "@/lib/config";
import { business } from "@/lib/server/business";
import { TERMS_MARKDOWN } from "./content";

export const metadata = { title: `Terms: ${APP_NAME}`, alternates: { canonical: "/terms" } };

export default function TermsPage() {
  if (!business()) notFound();
  return <LegalMarkdownPage source={TERMS_MARKDOWN} />;
}
