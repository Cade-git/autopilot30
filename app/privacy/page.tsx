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
        ["What we save", "Your account holds your email address, quiz answers (sex, age, height, weights, activity level and food preference), plan, meals, weigh-ins, steps, water, workouts and grocery checks, so they are there on every device you sign in on. A copy stays in your browser so the app works offline; signing out removes it. Supabase stores this data for us. We don't sell it or use it for advertising."],
        ["Signing in", "Supabase handles passwords and stores them scrambled; we never see yours. If you continue with Google, Google tells us your name, email address and profile picture. To stop password guessing, we count sign-in tries per visitor in scrambled form for up to two days. Like most websites, our hosting provider may log your IP address and the pages requested."],
        ["Payments", "Stripe handles payments. Stripe collects your card and contact details; we never see your full card number. We send Stripe your email address, and can see your payments and the status of your subscription. See Stripe's privacy policy for what it does with your data."],
        ["Cookies", "We use two cookies: one keeps you signed in, and one protects signing in with Google and lasts 15 minutes. We don't use advertising or tracking cookies."],
        ["Your choices", `You can delete your account and everything in it on the Account page, at any time. Stripe keeps payment records for as long as the law requires. Write to ${b.email} to ask what we hold about you or to have it corrected.`],
        ["Age", `${APP_NAME} is for adults aged 18 and over.`],
      ]}
    />
  );
}
