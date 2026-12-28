import { notFound } from "next/navigation";
import { LegalPage } from "@/components/legal/LegalPage";
import { REFUND_PROMISE } from "@/lib/clickwrap";
import { APP_NAME, PRICES } from "@/lib/config";
import { isPaywallEnabled } from "@/lib/flags";
import { business } from "@/lib/server/business";

export const metadata = { title: `Terms: ${APP_NAME}` };

const PRICE = `$${PRICES.yearly} a year or $${PRICES.monthly} a month`;

export default function TermsPage() {
  const b = business();
  if (!b) notFound();
  const access: [string, string][] = isPaywallEnabled()
    ? [
        ["What you get", `Creating an account is free. Using ${APP_NAME} takes a paid subscription for one person: ${PRICE}. It renews automatically at the same price until you cancel. ${REFUND_PROMISE}. ${b.name} sells and supports it.`],
      ]
    : [
        ["What you get", `Creating an account is free, and right now a free account includes the full app. We don't ask for a card, so a free account can't be charged and doesn't renew. ${b.name} runs and supports it.`],
        ["Paid subscriptions", `Paid subscriptions aren't on sale right now. The prices set for them are ${PRICE}, for one person. A free account never becomes a paid one by itself: you would have to choose a plan, agree to these terms and pay. The sections below about renewal, cancelling and refunds apply only to paid subscriptions.`],
      ];
  return (
    <LegalPage
      title="Terms"
      sections={[
        ["Who can use it", `${APP_NAME} is only for adults aged 18 to 80. It won't make a plan for anyone younger or older, and permission from a parent, guardian or doctor doesn't change that. It also won't make a plan for anyone already below a healthy weight for their height (BMI under 18.5).`],
        ...access,
        ["Renewal", "A paid subscription renews automatically every year or month, at the price you signed up for, and your card is charged each time until you cancel. If a renewal payment fails, access continues for 7 days while the card is retried."],
        ["Cancelling", `Cancel a paid subscription any time with "Cancel subscription", in the app under Settings or Progress, or on your Account page, then confirm on Stripe's page. You can also write to ${b.email}. You won't be charged again, and you keep access until the end of the period you paid for.`],
        ["Refunds", b.refundDays
          ? `Ask within ${b.refundDays} days of paying by writing to ${b.email}, and we'll refund that payment and end the subscription. Any rights you have by law still apply.`
          : `${REFUND_PROMISE}. Write to ${b.email} about a refund. Any rights you have by law still apply.`],
        ["Fair use", "One account is for one person, on all of their devices, with up to 30 new plans a month. Please don't share or resell it."],
        ["Not medical advice", `${APP_NAME} gives general wellness information and estimates. It doesn't diagnose or treat anything and can't promise results. Talk to a doctor before starting, especially if you are pregnant or breastfeeding, have a medical condition, take medicine, or have had an eating disorder. Stop and get help if you feel unwell.`],
        ["Food", "Check labels for allergens. Nutrition figures are approximate and vary by brand, portion and restaurant."],
        ["Contact", `${b.name}, ${b.email}`],
      ]}
    />
  );
}
