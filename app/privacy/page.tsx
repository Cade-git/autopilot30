import { notFound } from "next/navigation";
import { LegalPage } from "@/components/legal/LegalPage";
import { APP_NAME } from "@/lib/config";
import { business } from "@/lib/server/business";

export const metadata = { title: `Privacy: ${APP_NAME}` };

// Every statement here describes what the code does. Change it when the code changes.
export default function PrivacyPage() {
  const b = business();
  if (!b) notFound();
  return (
    <LegalPage
      title="Privacy"
      sections={[
        ["Who we are", `${APP_NAME} is run by ${b.name}. Questions: ${b.email}.`],
        ["What stays on your device", "Your quiz answers, plan, weigh-ins, steps and grocery checks are saved in your browser. We don't keep a copy. Clearing your browser data deletes them."],
        ["What reaches our server", "To build a plan, your browser sends your sex, age, height, weights, activity level, food preference, meals per day and start date. Our server uses them to work out the plan and doesn't save them. Like most websites, our hosting provider may log your IP address and the pages requested."],
        ["Payments", "Stripe handles payments. Stripe collects your card and contact details; we never see your full card number. We can see your email, payment status, restore code, and how many plans and devices a subscription has been used for. See Stripe's privacy policy for what it does with your data."],
        ["Cookies", "We use two cookies: one remembers that you subscribed, and one links a checkout to your browser. We don't use advertising or tracking cookies."],
        ["Your choices", `Write to ${b.email} to ask what we hold about your purchase, or to have it corrected or deleted where the law allows.`],
        ["Age", `${APP_NAME} is for adults aged 18 and over.`],
      ]}
    />
  );
}
