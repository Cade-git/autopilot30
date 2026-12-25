import { notFound } from "next/navigation";
import { LegalPage } from "@/components/legal/LegalPage";
import { APP_NAME } from "@/lib/config";
import { business } from "@/lib/server/business";

export const metadata = { title: `Terms: ${APP_NAME}` };

export default function TermsPage() {
  const b = business();
  if (!b) notFound();
  return (
    <LegalPage
      title="Terms"
      sections={[
        ["What you get", `${APP_NAME} is a subscription for one person: $39.99 a year or $12.99 a month. It renews at the same price until you cancel. You can cancel anytime in 1 tap. ${b.name} sells and supports it.`],
        ["Fair use", "One purchase can make 30 plans and be opened on 10 more devices with its restore code. Please don't share or resell it."],
        ["Refunds", b.refundDays
          ? `Ask within ${b.refundDays} days of paying by writing to ${b.email}, and we'll refund you. A refund ends your access. Any rights you have by law still apply.`
          : `Write to ${b.email} about a refund. Any rights you have by law still apply. A refund ends your access.`],
        ["Not medical advice", `${APP_NAME} gives general wellness information and estimates. It doesn't diagnose or treat anything and can't promise results. Talk to a doctor before starting, especially if you are pregnant or breastfeeding, have a medical condition, take medicine, or have had an eating disorder. Stop and get help if you feel unwell.`],
        ["Food", "Check labels for allergens. Nutrition figures are approximate and vary by brand, portion and restaurant."],
        ["Who can use it", "Adults from 18 to 80."],
        ["Contact", `${b.name}, ${b.email}`],
      ]}
    />
  );
}
